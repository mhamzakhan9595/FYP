const hre = require("hardhat");

async function main() {
  const deploymentInfo = require("../deployment-info.json");
  const artifact = require("../artifacts/contracts/BlockPassNFT.sol/BlockPassNFT.json");
  
  const nft = await hre.ethers.getContractAt(artifact.abi, deploymentInfo.blockPassNFT);
  
  const latestTokenId = await nft.getLatestTokenId();
  console.log("=== ON-CHAIN TOKENS ===\n");
  console.log("Latest token ID:", latestTokenId.toString());
  
  for (let i = 0; i <= latestTokenId; i++) {
    try {
      const owner = await nft.ownerOf(i);
      const eventId = await nft.getEventId(i);
      const isUsable = await nft.isTicketUsable(i);
      const resaleCount = await nft.getResaleCount(i);
      console.log(`Token #${i}: event=${eventId} owner=${owner?.substring(0,10)}... usable=${isUsable} resales=${resaleCount}`);
    } catch(e) {
      // token might be burned or doesn't exist
    }
  }
}

main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });