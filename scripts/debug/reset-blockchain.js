//(Reset Blockchain only)
// scripts/reset-blockchain.js
// Run: node scripts/reset-blockchain.js

const { execSync } = require('fs');
const fs = require('fs');
const path = require('path');

console.log('\n========================================');
console.log('⛓️  RESETTING BLOCKCHAIN ONLY');
console.log('========================================\n');

// Step 1: Kill Hardhat node if running
console.log('1. Stopping Hardhat node...');
try {
    process.kill(require('child_process').spawn('taskkill', ['/im', 'node.exe', '/f']));
} catch(e) {}

// Step 2: Delete Hardhat cache and artifacts
console.log('2. Deleting Hardhat cache...');
try {
    fs.rmSync('./cache', { recursive: true, force: true });
    fs.rmSync('./artifacts', { recursive: true, force: true });
    console.log('✅ Cache deleted');
} catch(e) {}

// Step 3: Delete deployment info
console.log('3. Deleting deployment-info.json...');
try {
    fs.unlinkSync('./deployment-info.json');
    console.log('✅ Deployment info deleted');
} catch(e) {}

console.log('\n✅ Blockchain reset complete!');
console.log('\nNext steps:');
console.log('   1. npx hardhat node (start fresh chain)');
console.log('   2. npx hardhat run scripts/deploy-fixed.js --network localhost');
console.log('   3. Restart backend & frontend\n');