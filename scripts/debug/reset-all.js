//(Complete Reset - Both DB + Blockchain)
// scripts/reset-all.js
// Run: node scripts/reset-all.js

const { execSync } = require('child_process');
const fs = require('fs');

console.log('\n========================================');
console.log('🔄 COMPLETE SYSTEM RESET');
console.log('   (MongoDB + Blockchain)');
console.log('========================================\n');

// ==================== STEP 1: Reset MongoDB ====================
console.log('📦 STEP 1: Resetting MongoDB...');
try {
    execSync(`mongosh --eval "
        use blockpass;
        db.users.deleteMany({});
        db.events.deleteMany({});
        db.tickets.deleteMany({});
        db.listings.deleteMany({});
        db.authchallenges.deleteMany({});
        db.processedevents.deleteMany({});
        db.systemstates.deleteMany({});
        db.counters.updateOne({ name: 'eventId' }, { $set: { seq: 0 } }, { upsert: true });
        print('✅ MongoDB reset complete');
    "`, { stdio: 'inherit' });
} catch (err) {
    console.log('❌ MongoDB reset error:', err.message);
}

// ==================== STEP 2: Reset Blockchain ====================
console.log('\n⛓️ STEP 2: Resetting Blockchain...');

// Kill Hardhat node
console.log('   Stopping Hardhat node...');
try {
    execSync('taskkill /f /im node.exe', { stdio: 'ignore' });
} catch(e) {}

// Delete cache and artifacts
console.log('   Deleting Hardhat cache...');
try {
    fs.rmSync('./cache', { recursive: true, force: true });
    fs.rmSync('./artifacts', { recursive: true, force: true });
} catch(e) {}

// Delete deployment info
console.log('   Deleting deployment-info.json...');
try {
    fs.unlinkSync('./deployment-info.json');
} catch(e) {}

console.log('✅ Blockchain reset complete');

// ==================== STEP 3: Deploy Fresh Contracts ====================
console.log('\n🔗 STEP 3: Deploying fresh contracts...');
console.log('   Starting Hardhat node in background...');
console.log('   Waiting 5 seconds...');

// Start Hardhat node in background
const { spawn } = require('child_process');
const hardhatNode = spawn('npx', ['hardhat', 'node'], { 
    detached: true, 
    stdio: 'ignore',
    shell: true 
});
hardhatNode.unref();

// Wait for node to start
setTimeout(() => {
    try {
        execSync('npx hardhat run scripts/deploy-fixed.js --network localhost', { 
            stdio: 'inherit',
            cwd: process.cwd()
        });
        console.log('✅ Fresh deployment complete');
    } catch (err) {
        console.log('❌ Deployment error:', err.message);
    }
}, 5000);

console.log('\n========================================');
console.log('✅ FULL RESET COMPLETE!');
console.log('========================================');
console.log('\nNext steps:');
console.log('   1. Restart backend: cd backend && npm start');
console.log('   2. Restart frontend: cd frontend && npm run dev');
console.log('   3. Clear browser localStorage');
console.log('   4. Login - deployer will be ADMIN');
console.log('   5. New wallets will be USER');
console.log('========================================\n');