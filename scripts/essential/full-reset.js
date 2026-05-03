//D:\uiChange\TILL_PROGREESS\Till_ProgressFYP\FYP\scripts\essential\full-reset.js
const mongoose = require('mongoose');

async function fullReset() {
  await mongoose.connect('mongodb://localhost:27017/blockpass');
  
  // 1. Clear all events
  await mongoose.connection.db.collection('events').deleteMany({});
  console.log('✅ Events cleared');
  
  // 2. Read highest eventId from blockchain
  const hre = require('hardhat');
  const deploymentInfo = require('../../deployment-info.json');
  const artifact = require('../../artifacts/contracts/BlockPassNFT.sol/BlockPassNFT.json');
  
  const nft = await hre.ethers.getContractAt(artifact.abi, deploymentInfo.blockPassNFT);
  
  let maxOnChainId = 0;
  for (let i = 1; i <= 100; i++) {
    try {
      const info = await nft.eventInfo(i);
      if (info.organizer !== '0x0000000000000000000000000000000000000000') {
        maxOnChainId = i;
      }
    } catch {
      break; // no more events
    }
  }
  
  console.log(`Highest on-chain event ID: ${maxOnChainId}`);
  
  // 3. Set counter to maxOnChainId (next event will be maxOnChainId + 1)
  await mongoose.connection.db.collection('counters').updateOne(
    { name: 'eventId' },
    { $set: { seq: maxOnChainId } },
    { upsert: true }
  );
  
  console.log(`✅ Counter set to ${maxOnChainId} — next event will be ${maxOnChainId + 1}`);
  
  await mongoose.disconnect();
  console.log('✅ Full reset complete — DB and blockchain are now synchronized');
}

fullReset().catch(console.error);