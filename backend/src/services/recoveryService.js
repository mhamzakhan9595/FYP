// ============================================================
// RECOVERY SERVICE - Handles blockchain reset detection & recovery
// ============================================================
import { ethers } from 'ethers';
import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

class RecoveryService {
    constructor() {
        this.provider = new ethers.JsonRpcProvider(process.env.RPC_URL || 'http://127.0.0.1:8545');
    }

    /**
     * Check if blockchain has been reset (current block < stored block)
     */
    async detectReset() {
        const db = mongoose.connection.db;
        
        const currentBlock = await this.provider.getBlockNumber();
        const storedDoc = await db.collection('systemstates').findOne({ key: 'lastProcessedBlock' });
        const storedBlock = storedDoc ? Number(storedDoc.value) : null;
        
        console.log('\n🔍 RESET DETECTION:');
        console.log(`   Current chain block: ${currentBlock}`);
        console.log(`   Stored cursor: ${storedBlock ?? 'null (first run)'}`);
        
        if (!storedBlock) {
            return { reset: false, currentBlock, storedBlock: null, reason: 'first_run' };
        }
        
        if (currentBlock < storedBlock) {
            return { 
                reset: true, 
                currentBlock, 
                storedBlock, 
                reason: `blockchain_reset (chain is ${storedBlock - currentBlock} blocks behind cursor)` 
            };
        }
        
        return { reset: false, currentBlock, storedBlock, reason: 'normal' };
    }

    /**
     * Check if contracts exist on-chain
     */
    async areContractsDeployed() {
        const nftAddr = process.env.BLOCKPASS_NFT_ADDRESS;
        const mkAddr = process.env.MARKETPLACE_ADDRESS;
        
        const [nftCode, mkCode] = await Promise.all([
            this.provider.getCode(nftAddr),
            this.provider.getCode(mkAddr),
        ]);
        
        return {
            nftDeployed: nftCode !== '0x' && nftCode.length > 10,
            marketplaceDeployed: mkCode !== '0x' && mkCode.length > 10,
        };
    }

    /**
     * Get on-chain statistics
     */
    async getOnChainStats() {
        try {
            const artifactPath = path.resolve(__dirname, '../../../artifacts/contracts/BlockPassNFT.sol/BlockPassNFT.json');
            const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
            
            const nft = new ethers.Contract(
                process.env.BLOCKPASS_NFT_ADDRESS,
                artifact.abi,
                this.provider
            );
            
            const totalMinted = Number(await nft.totalMinted());
            
            // Scan for events on-chain
            const events = [];
            for (let eid = 1; eid <= 50; eid++) {
                try {
                    const info = await nft.eventInfo(eid);
                    if (info.organizer !== '0x0000000000000000000000000000000000000000') {
                        events.push({
                            eventId: eid,
                            organizer: info.organizer,
                            maxTickets: Number(info.maxTickets),
                            ticketsMinted: Number(info.ticketsMinted),
                            active: info.active,
                        });
                    }
                } catch {
                    break;
                }
            }
            
            return { totalMinted, eventCount: events.length, events };
        } catch (error) {
            console.error('Error reading on-chain stats:', error.message);
            return null;
        }
    }

    /**
     * Get database statistics
     */
    async getDBStats() {
        const db = mongoose.connection.db;
        const [tickets, events, listings, users, cursor] = await Promise.all([
            db.collection('tickets').countDocuments(),
            db.collection('events').countDocuments(),
            db.collection('listings').countDocuments(),
            db.collection('users').countDocuments(),
            db.collection('systemstates').findOne({ key: 'lastProcessedBlock' }),
        ]);
        
        return {
            tickets, events, listings, users,
            lastProcessedBlock: cursor ? Number(cursor.value) : null,
        };
    }

    /**
     * Clean database collections (for reset recovery)
     */
    async cleanDatabase(keepUsers = true) {
        const db = mongoose.connection.db;
        console.log('\n🧹 CLEANING DATABASE...');
        
        const collections = ['tickets', 'events', 'listings', 'systemstates'];
        if (!keepUsers) collections.push('users');
        
        for (const col of collections) {
            const result = await db.collection(col).deleteMany({});
            console.log(`   ✅ ${col}: deleted ${result.deletedCount} documents`);
        }
        
        // Reset event counter
        await db.collection('counters').updateOne(
            { name: 'eventId' },
            { $set: { seq: 0 } },
            { upsert: true }
        );
        console.log('   ✅ eventId counter reset to 0');
    }

    /**
     * Validate consistency between blockchain and database
     */
    async validateConsistency() {
        console.log('\n🔍 VALIDATING DB ↔ BLOCKCHAIN CONSISTENCY...');
        
        const onChain = await this.getOnChainStats();
        const db = await this.getDBStats();
        
        if (!onChain) {
            return { consistent: false, reason: 'Cannot read on-chain state' };
        }
        
        const issues = [];
        
        if (onChain.totalMinted !== db.tickets) {
            issues.push(`Tokens: ${onChain.totalMinted} on-chain vs ${db.tickets} in DB`);
        }
        
        if (onChain.eventCount !== db.events) {
            issues.push(`Events: ${onChain.eventCount} on-chain vs ${db.events} in DB`);
        }
        
        if (issues.length === 0) {
            console.log('   ✅ CONSISTENT - No mismatches found');
            return { consistent: true };
        }
        
        console.log('   ⚠️ INCONSISTENCIES:');
        issues.forEach(i => console.log(`      - ${i}`));
        
        return { consistent: false, reason: issues.join('; ') };
    }

    /**
     * Perform full recovery after blockchain reset
     */
    async performRecovery(keepUsers = true) {
        console.log('\n🔄 PERFORMING RECOVERY...');
        
        // Step 1: Clean DB (keep users)
        await this.cleanDatabase(keepUsers);
        
        // Step 2: Verify contracts exist
        const contracts = await this.areContractsDeployed();
        if (!contracts.nftDeployed) {
            console.log('   ❌ NFT contract not deployed! Run deploy script first.');
            return { success: false, reason: 'contracts_not_deployed' };
        }
        
        // Step 3: Reset cursor to current block
        const currentBlock = await this.provider.getBlockNumber();
        const db = mongoose.connection.db;
       // Reset cursor to 0 so listener catches ALL events from genesis
await db.collection('systemstates').updateOne(
    { key: 'lastProcessedBlock' },
    { $set: { key: 'lastProcessedBlock', value: 0, updatedAt: new Date() } },
    { upsert: true }
);
console.log(`   ✅ Cursor reset to block 0 (will re-index everything)`);
        
        // Step 4: Seed admin wallet if configured
        if (keepUsers && process.env.ADMIN_WALLET) {
            const w = process.env.ADMIN_WALLET.toLowerCase();
            await db.collection('users').updateOne(
                { wallet: w },
                { $set: { role: 'admin', isSuperAdmin: true, updatedAt: new Date() } },
                { upsert: true }
            );
            console.log(`   👑 Admin seeded: ${w}`);
        }
        
        console.log('   ✅ Recovery complete - listener will index new events\n');
        return { success: true };
    }

    /**
     * Sync events from blockchain to DB (fixes the empty events issue)
     */
    async syncEventsFromChain() {
        console.log('\n📅 SYNCING EVENTS FROM BLOCKCHAIN...');
        
        const onChain = await this.getOnChainStats();
        if (!onChain || onChain.events.length === 0) {
            console.log('   No events found on-chain');
            return;
        }
        
        const db = mongoose.connection.db;
        let synced = 0;
        
        for (const evt of onChain.events) {
       for (const evt of onChain.events) {
    const existing = await db.collection('events').findOne({ eventId: evt.eventId });

    if (!existing) {
        await db.collection('events').insertOne({
            eventId: evt.eventId,
            name: `Event #${evt.eventId}`,
            description: 'Synced from blockchain (original metadata unavailable)',
            organizer: evt.organizer.toLowerCase(),
            date: new Date(),
            venue: 'TBA',
            maxTickets: evt.maxTickets,
            ticketPrice: '0',
            maxResalePrice: '0',
            royaltyBps: 500,
            maxResales: 3,
            isActive: evt.active,
            status: 'approved',
            source: 'blockchain_sync', // ✅ IMPORTANT
            createdAt: new Date(),
            updatedAt: new Date(),
        });

        synced++;
        console.log(`   ✅ Synced event #${evt.eventId}`);
    } else {
        // ✅ UPDATE ONLY SAFE FIELDS (DO NOT OVERWRITE METADATA)
        await db.collection('events').updateOne(
            { eventId: evt.eventId },
            {
                $set: {
                    maxTickets: evt.maxTickets,
                    isActive: evt.active,
                    lastSyncedAt: new Date(),
                }
            }
        );

        console.log(`   🔄 Updated event #${evt.eventId} from chain`);
    }
}}
        
        // Update counter if needed
        if (onChain.events.length > 0) {
            const maxEventId = Math.max(...onChain.events.map(e => e.eventId));
            await db.collection('counters').updateOne(
                { name: 'eventId' },
                { $set: { seq: maxEventId } },
                { upsert: true }
            );
            console.log(`   ✅ Event counter set to ${maxEventId}`);
        }
        
        console.log(`   Synced ${synced} events from blockchain\n`);
    }
}

export default new RecoveryService();