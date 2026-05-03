//D:\uiChange\TILL_PROGREESS\Till_ProgressFYP\FYP\scripts\essential\reset.js

const { execSync } = require('child_process');

console.log('\n' + '='.repeat(60));
console.log('🔄 COMPLETE SYSTEM RESET');
console.log('='.repeat(60) + '\n');

// ==================== STEP 1: Reset MongoDB via mongosh ====================
console.log('📦 STEP 1: Resetting MongoDB...');
console.log('Please run these commands in mongosh (open new terminal):');
console.log('');
console.log('   mongosh');
console.log('   use blockpass');
console.log('   db.events.deleteMany({})');
console.log('   db.tickets.deleteMany({})');
console.log('   db.listings.deleteMany({})');
console.log('   db.users.deleteMany({})');
console.log('   db.authchallenges.deleteMany({})');
console.log('   db.processedevents.deleteMany({})');
console.log('   db.systemstates.deleteMany({})');
console.log('   db.counters.updateOne({ name: "eventId" }, { $set: { seq: 0 } }, { upsert: true })');
console.log('   exit');
console.log('');

// ==================== STEP 2: Redeploy contracts ====================
console.log('🔗 STEP 2: Redeploying contracts...');
try {
    execSync('npx hardhat run scripts/deploy-fixed.js --network localhost', { 
        stdio: 'inherit',
        cwd: process.cwd()
    });
    console.log('✅ Contracts redeployed');
} catch (err) {
    console.log('❌ Deployment failed:', err.message);
}

// ==================== STEP 3: Grant roles via Hardhat console ====================
console.log('\n🔑 STEP 3: Granting organizer roles...');
console.log('Please run these commands in Hardhat console:');
console.log('');
console.log('   npx hardhat console --network localhost');
console.log('');
console.log('   const nft = await ethers.getContractAt("BlockPassNFT", "0x5FbDB2315678afecb367f032d93F642f64180aa3")');
console.log('   const signers = await ethers.getSigners()');
console.log('   await nft.grantOrganizerRole(signers[1].address)');
console.log('   await nft.grantOrganizerRole(signers[2].address)');
console.log('   await nft.grantOrganizerRole(signers[3].address)');
console.log('   .exit');
console.log('');

console.log('\n' + '='.repeat(60));
console.log('✅ After completing steps 1-3, restart:');
console.log('   1. Backend: cd backend && npm start');
console.log('   2. Frontend: cd frontend && npm run dev');
console.log('   3. Clear browser localStorage');
console.log('='.repeat(60) + '\n');