const hre = require("hardhat");

async function main() {
  const deploymentInfo = require("../deployment-info.json");
  const artifact = require("../artifacts/contracts/BlockPassNFT.sol/BlockPassNFT.json");
  
  const nft = await hre.ethers.getContractAt(artifact.abi, deploymentInfo.blockPassNFT);
  
  // Query past TicketMinted events
  const events = await nft.queryFilter('TicketMinted', 0, 'latest');
  
  if (events.length > 0) {
    const sample = events[events.length - 1]; // latest event
    console.log("=== TICKET MINTED EVENT STRUCTURE ===\n");
    console.log("Event object keys:", Object.keys(sample));
    console.log("\nEvent args:", sample.args);
    console.log("\nTransaction hash:", sample.transactionHash);
    console.log("Block number:", sample.blockNumber);
    console.log("Log index:", sample.logIndex);
    console.log("\nFull args breakdown:");
    console.log("  tokenId:", sample.args?.tokenId?.toString());
    console.log("  eventId:", sample.args?.eventId?.toString());
    console.log("  to:", sample.args?.to);
    console.log("  maxResales:", sample.args?.maxResales?.toString());
    console.log("  maxResalePrice:", sample.args?.maxResalePrice?.toString());
  } else {
    console.log("No TicketMinted events found");
  }
}

main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });