const hre = require("hardhat");

async function main() {
  const deploymentInfo = require("../deployment-info.json");
  const artifact = require("../artifacts/contracts/BlockPassNFT.sol/BlockPassNFT.json");
  
  const nft = await hre.ethers.getContractAt(artifact.abi, deploymentInfo.blockPassNFT);
  
  console.log("=== EVENT #11 ON-CHAIN STATE ===\n");
  
  const info = await nft.eventInfo(11);
  console.log("Organizer:", info[0]);
  console.log("Max Tickets:", info[1].toString());
  console.log("Tickets Minted:", info[2].toString());
  console.log("End Time:", info[3].toString());
  console.log("Active:", info[4]);
  
  const remaining = info[1] - info[2];
  console.log("\nRemaining capacity:", remaining.toString());
  
  if (remaining > 0n && info[4] === true) {
    console.log("✅ Event is mintable!");
    console.log(`Trying manual mint of 2 tickets from console...`);
    
    const [admin, user, organizer] = await hre.ethers.getSigners();
    try {
      const tx = await nft.connect(organizer).mintTickets(
        11,                  // eventId
        organizer.address,   // to
        2,                   // count
        3,                   // maxResales
        0                    // maxResalePrice (0 = unlimited)
      );
      console.log("✅ Mint tx sent:", tx.hash);
      const receipt = await tx.wait();
      console.log("✅ Mint confirmed in block:", receipt.blockNumber);
    } catch(e) {
      console.log("❌ Manual mint also failed:", e.reason || e.message?.substring(0, 100));
    }
  } else {
    console.log("❌ Event cannot mint — remaining:", remaining.toString(), "active:", info[4]);
  }
}

main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });