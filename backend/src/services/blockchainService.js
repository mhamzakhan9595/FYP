
import { ethers } from 'ethers';
import dotenv from 'dotenv';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

dotenv.config();

const __dirname = dirname(fileURLToPath(import.meta.url));

// ==================== NONCE MANAGER CLASS ====================
// This prevents the "nonce has already been used" error
class NonceManager {
    constructor(provider) {
        this.provider = provider;
        this.nonceCache = new Map(); // address -> next nonce
        this.pendingTransactions = new Map(); // address -> Promise
        this.locks = new Map(); // address -> boolean
    }

    async _getAddress(signer) {
        return await signer.getAddress();
    }
async getNextNonce(address) {
    while (this.locks.get(address)) {
        await new Promise(resolve => setTimeout(resolve, 50));
    }
    this.locks.set(address, true);
    
    try {
        // Wait for pending transaction to complete
        if (this.pendingTransactions.has(address)) {
            await this.pendingTransactions.get(address);
        }
        
        // ALWAYS get fresh nonce from chain (don't trust cache after restart)
        const freshNonce = await this.provider.getTransactionCount(address, 'pending');
        
        // Use the higher of cached nonce or fresh nonce
        const cachedNonce = this.nonceCache.get(address) || 0;
        const nonce = Math.max(freshNonce, cachedNonce);
        
        this.nonceCache.set(address, nonce + 1);
        
        console.log(`📊 Assigned nonce ${nonce} to ${address.slice(0, 10)}... (fresh: ${freshNonce}, cached: ${cachedNonce})`);
        return nonce;
    } finally {
        this.locks.delete(address);
    }
}

    async executeTransaction(signer, contract, methodName, args = [], options = {}) {
        const address = await signer.getAddress();
        const contractWithSigner = contract.connect(signer);
        
        const promise = (async () => {
            const nonce = await this.getNextNonce(address);
            
            // Estimate gas if not provided
            let gasLimit = options.gasLimit;
            if (!gasLimit) {
                try {
                    const estimate = await contractWithSigner[methodName].estimateGas(...args, { 
                        ...options,
                        nonce 
                    });
                    // Add 20% buffer for safety
                    gasLimit = (estimate * 120n) / 100n;
                    console.log(`⛽ Gas estimate for ${methodName}: ${estimate.toString()}, using ${gasLimit.toString()}`);
                } catch (estimateError) {
                    console.warn(`⚠️ Gas estimation failed for ${methodName}:`, estimateError.message);
                    gasLimit = 500000n; // Default fallback for complex transactions
                }
            }
            
            // Send transaction with explicit nonce
            console.log(`📤 Sending ${methodName} with nonce ${nonce}...`);
            const tx = await contractWithSigner[methodName](...args, {
                ...options,
                nonce,
                gasLimit,
            });
            
            console.log(`⏳ Waiting for confirmation: ${tx.hash}`);
            const receipt = await tx.wait();
            console.log(`✅ Transaction confirmed: ${tx.hash} in block ${receipt.blockNumber}`);
            
            // Refresh nonce cache after successful transaction
            const currentNonce = await this.provider.getTransactionCount(address, 'pending');
            this.nonceCache.set(address, currentNonce);
            console.log(`📊 Refreshed nonce cache for ${address.slice(0, 10)}...: ${currentNonce}`);
            
            return receipt;
        })();
        
        this.pendingTransactions.set(address, promise);
        
        try {
            return await promise;
        } finally {
            if (this.pendingTransactions.get(address) === promise) {
                this.pendingTransactions.delete(address);
            }
        }
    }

    // Reset nonce cache for an address (useful after errors)
    async resetNonce(address) {
        const freshNonce = await this.provider.getTransactionCount(address, 'pending');
        this.nonceCache.set(address, freshNonce);
        this.pendingTransactions.delete(address);
        this.locks.delete(address);
        console.log(`🔄 Reset nonce for ${address.slice(0, 10)}... to ${freshNonce}`);
        return freshNonce;
    }
}

// ==================== ABI LOADER ====================
function loadArtifact(name) {
    const candidates = [
        resolve(__dirname, '../../../artifacts/contracts', `${name}.sol`, `${name}.json`),
        resolve(__dirname, '../../artifacts/contracts', `${name}.sol`, `${name}.json`),
    ];
    for (const p of candidates) {
        try { return JSON.parse(readFileSync(p, 'utf8')); } catch { /* try next */ }
    }
    throw new Error(`Artifact ${name} not found. Run: npx hardhat compile`);
}

// ==================== PROVIDER & SIGNERS ====================
export const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);

const _validatorSigner = () => {
    if (!process.env.VALIDATOR_PRIVATE_KEY) throw new Error('VALIDATOR_PRIVATE_KEY missing');
    return new ethers.Wallet(process.env.VALIDATOR_PRIVATE_KEY, provider);
};

const _adminSigner = () => {
    if (!process.env.ADMIN_PRIVATE_KEY) throw new Error('ADMIN_PRIVATE_KEY missing');
    return new ethers.Wallet(process.env.ADMIN_PRIVATE_KEY, provider);
};

// ==================== BLOCKCHAIN SERVICE ====================
class BlockchainService {
    constructor() {
        const nftArt = loadArtifact('BlockPassNFT');
        const mkArt = loadArtifact('Marketplace');
        
        this.provider = provider;
        this.nonceManager = new NonceManager(provider);
        
        this.nft = new ethers.Contract(process.env.BLOCKPASS_NFT_ADDRESS, nftArt.abi, provider);
        this.mk = new ethers.Contract(process.env.MARKETPLACE_ADDRESS, mkArt.abi, provider);
        
        console.log('✅ BlockchainService initialized with NonceManager');
    }

    // ==================== READ OPERATIONS ====================
    async getOwner(id) { 
    console.log(`🔍 getOwner called for token ${id}`);
    try {
        const owner = await this.nft.ownerOf(id);
        console.log(`✅ Owner of token ${id}: ${owner}`);
        return owner;
    } catch (error) {
        console.error(`❌ getOwner failed for token ${id}:`, error.message);
        console.error(`   Full error:`, error);
        throw error;
    }
}
    
    async getResaleCount(id) { 
        return Number(await this.nft.getResaleCount(id)); 
    }
    
    async isTicketUsable(id) { 
        return Boolean(await this.nft.isTicketUsable(id)); 
    }

    /** Check if a wallet is an on-chain validator for the given eventId */
    async isEventValidator(eventId, walletAddress) {
        try {
            return Boolean(await this.nft.eventValidators(Number(eventId), walletAddress));
        } catch (e) {
            console.error(`isEventValidator(${eventId}, ${walletAddress}):`, e.message);
            return false;
        }
    }

    async ticketUsedOnChain(id) {
        try {
            return Boolean(await this.nft.ticketUsed(id));
        } catch (e) {
            console.error(`ticketUsedOnChain ${id}:`, e.message);
            return false;
        }
    }
    
    async getMaxResales(id) { 
        return Number(await this.nft.getMaxResales(id)); 
    }
    
    async getEventId(id) { 
        return Number(await this.nft.getEventId(id)); 
    }

    async getEventInfo(eid) {
        try {
            const r = await this.nft.eventInfo(eid);
            return {
                organizer: r.organizer || r[0],
                maxTickets: Number(r.maxTickets ?? r[1]),
                ticketsMinted: Number(r.ticketsMinted ?? r[2]),
                endTime: Number(r.endTime ?? r[3]),
                active: Boolean(r.active ?? r[4]),
            };
        } catch (error) {
            console.error(`getEventInfo failed for ${eid}:`, error.message);
            return null;
        }
    }

    async getListing(id) {
        const L = await this.mk.getListing(id);
        return {
            seller: L.seller || L[0],
            price: ethers.formatEther(L.price ?? L[1]),
            maxPrice: ethers.formatEther(L.maxPrice ?? L[2]),
            active: Boolean(L.active ?? L[3]),
        };
    }

    async checkEventExistsOnChain(eventId) {
        try {
            const info = await this.getEventInfo(eventId);
            return info !== null && info.organizer !== '0x0000000000000000000000000000000000000000';
        } catch {
            return false;
        }
    }

    // ==================== WRITE OPERATIONS (Admin) with Nonce Management ====================
    
    async grantOrganizerRole(wallet) {
        console.log(`🔐 Granting ORGANIZER_ROLE to ${wallet}...`);
        const signer = _adminSigner();
        const receipt = await this.nonceManager.executeTransaction(
            signer, 
            this.nft, 
            'grantOrganizerRole', 
            [wallet]
        );
        console.log(`✅ ORGANIZER_ROLE granted to ${wallet}`);
        return receipt;
    }

    async revokeOrganizerRole(wallet) {
        console.log(`🔐 Revoking ORGANIZER_ROLE from ${wallet}...`);
        const signer = _adminSigner();
        const receipt = await this.nonceManager.executeTransaction(
            signer, 
            this.nft, 
            'revokeOrganizerRole', 
            [wallet]
        );
        console.log(`✅ ORGANIZER_ROLE revoked from ${wallet}`);
        return receipt;
    }

async createEvent(eventId, maxTickets, maxResales, endTime) {
    console.log(`🎪 Creating event ${eventId} on-chain...`);
    const signer = _adminSigner();
    
    // First check if event already exists
    const exists = await this.checkEventExistsOnChain(eventId);
    if (exists) {
        console.log(`⚠️ Event ${eventId} already exists on-chain, skipping creation`);
        return { success: true, hash: 'already-exists', status: 'skipped' };
    }
    
    try {
        const receipt = await this.nonceManager.executeTransaction(
            signer, 
            this.nft, 
            'createEvent', 
            [Number(eventId), Number(maxTickets), Number(maxResales) || 3, Number(endTime) || 0]
        );
        console.log(`✅ Event ${eventId} created on-chain: ${receipt.hash}`);
        return { success: true, transactionHash: receipt.hash, receipt };
    } catch (error) {
        console.error(`❌ createEvent failed for event ${eventId}:`, error.message);
        
        // Check if event was actually created despite error
        const stillExists = await this.checkEventExistsOnChain(eventId);
        if (stillExists) {
            console.log(`✅ Event ${eventId} was created successfully despite error`);
            return { success: true, hash: 'already-exists', status: 'created-despite-error' };
        }
        
        throw error;
    }
}

// ADD THIS NEW METHOD after the existing createEvent method:
async createEventAsOrganizer(eventId, maxTickets, maxResales, endTime, organizerPrivateKey) {
    console.log(`🎪 Creating event ${eventId} on-chain as organizer...`);
    
    // Check if event already exists
    const exists = await this.checkEventExistsOnChain(eventId);
    if (exists) {
        console.log(`⚠️ Event ${eventId} already exists on-chain, skipping creation`);
        return { success: true, hash: 'already-exists', status: 'skipped' };
    }
    
    try {
        // Create a signer from the organizer's private key
        // For Hardhat local: we know the private keys
        const organizerSigner = new ethers.Wallet(organizerPrivateKey, this.provider);
        const nftWithOrganizer = this.nft.connect(organizerSigner);
        
        // First, grant ORGANIZER_ROLE to this organizer (admin must do this)
        const adminSigner = _adminSigner();
        const nftWithAdmin = this.nft.connect(adminSigner);
        
        const organizerAddress = await organizerSigner.getAddress();
        
        // Check if organizer already has role
        const ORGANIZER_ROLE = await this.nft.ORGANIZER_ROLE();
        const hasRole = await this.nft.hasRole(ORGANIZER_ROLE, organizerAddress);
        
        if (!hasRole) {
            console.log(`🔐 Granting ORGANIZER_ROLE to ${organizerAddress}...`);
            await this.nonceManager.executeTransaction(
                adminSigner,
                this.nft,
                'grantOrganizerRole',
                [organizerAddress]
            );
        }
        
        // Now create event with organizer's wallet
        const receipt = await this.nonceManager.executeTransaction(
            organizerSigner,
            this.nft,
            'createEvent',
            [Number(eventId), Number(maxTickets), Number(maxResales) || 3, Number(endTime) || 0]
        );
        
        console.log(`✅ Event ${eventId} created on-chain by organizer: ${receipt.hash}`);
        return { success: true, transactionHash: receipt.hash, receipt };
        
    } catch (error) {
        console.error(`❌ createEventAsOrganizer failed for event ${eventId}:`, error.message);
        throw error;
    }
}
    // ==================== WRITE OPERATIONS (Validator) ====================
    
    async markTicketUsed(tokenId) {
        console.log(`🎫 Marking ticket ${tokenId} as used...`);
        const signer = _adminSigner();
        const receipt = await this.nonceManager.executeTransaction(
            signer, 
            this.nft, 
            'markTicketUsed', 
            [tokenId]
        );
        console.log(`✅ Ticket ${tokenId} marked as used: ${receipt.hash}`);
        return receipt;
    }

    /**
     * Relayer wallet (EVENT_DELIST_RELAYER_PRIVATE_KEY or ADMIN_PRIVATE_KEY) must be NFT DEFAULT_ADMIN
     * or the event organizer to succeed on-chain.
     */
    async relayCancelListingsForCancelledEventBatch(eventId, tokenIds) {
        const pk = process.env.EVENT_DELIST_RELAYER_PRIVATE_KEY || process.env.ADMIN_PRIVATE_KEY;
        if (!pk) throw new Error('EVENT_DELIST_RELAYER_PRIVATE_KEY or ADMIN_PRIVATE_KEY required');
        const signer = new ethers.Wallet(pk, this.provider);
        const ids = tokenIds.map((t) => Number(t));
        console.log(`🧹 Relayer: cancelListingsForCancelledEvent event=${eventId} count=${ids.length}`);
        return this.nonceManager.executeTransaction(
            signer,
            this.mk,
            'cancelListingsForCancelledEvent',
            [Number(eventId), ids],
            { gasLimit: 3500000n }
        );
    }

    // ==================== UTILITY ====================
    
    async resetNonceForAdmin() {
        const signer = _adminSigner();
        const address = await signer.getAddress();
        return this.nonceManager.resetNonce(address);
    }
}

export default new BlockchainService();

