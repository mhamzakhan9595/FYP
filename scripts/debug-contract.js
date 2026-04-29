// scripts/debug-contract.js
const hre = require("hardhat");

async function main() {
  console.log("=== CONTRACT STATE DEBUGGER ===\n");
  
  // Load deployment info
  const deploymentInfo = require("../deployment-info.json");
  console.log("Deployment info loaded:");
  console.log("  BlockPassNFT:", deploymentInfo.blockPassNFT);
  console.log("  Marketplace:", deploymentInfo.marketplace);
  
  // Get contract factories and attach
  const BlockPassNFT = await hre.ethers.getContractFactory("BlockPassNFT");
  const Marketplace = await hre.ethers.getContractFactory("Marketplace");
  
  const nft = BlockPassNFT.attach(deploymentInfo.blockPassNFT);
  const marketplace = Marketplace.attach(deploymentInfo.marketplace);
  
  console.log("\n✅ Contracts attached successfully");
  console.log("  NFT:", nft.address);
  console.log("  Marketplace:", marketplace.address);
  
  // Get signers
  const [admin, user, organizer] = await hre.ethers.getSigners();
  console.log("\n=== SIGNERS ===");
  console.log("  Admin:", admin.address);
  console.log("  User:", user.address);
  console.log("  Organizer:", organizer.address);
  
  // Check total events
  let totalEvents;
  try {
    totalEvents = await nft.eventCounter();
    console.log("\n=== ON-CHAIN EVENTS ===");
    console.log("Total events:", totalEvents.toString());
  } catch (e) {
    console.log("\n❌ Cannot read eventCounter():", e.message);
    return;
  }
  
  // Loop through all events
  for (let i = 1; i <= totalEvents; i++) {
    try {
      const info = await nft.getEventInfo(i);
      console.log(`\n--- Event #${i} ---`);
      console.log("  Name:", info.name);
      console.log("  Organizer:", info.organizer);
      console.log("  Max Tickets:", info.maxTickets.toString());
      console.log("  Tickets Minted:", info.ticketsMinted.toString());
      console.log("  Remaining:", (info.maxTickets - info.ticketsMinted).toString());
      console.log("  Active:", info.active);
      console.log("  Status:", ["Inactive", "Active", "Cancelled"][info.status]);
      
      // Check if this event is the one we want
      const remaining = info.maxTickets - info.ticketsMinted;
      if (remaining > 0n) {
        console.log(`  ✅ Can mint up to ${remaining.toString()} more tickets`);
      } else {
        console.log("  ❌ NO tickets remaining");
      }
    } catch (e) {
      console.log(`\n--- Event #${i} --- ERROR:`, e.reason || e.message);
    }
  }
  
  // Find events with remaining capacity
  console.log("\n=== EVENTS WITH CAPACITY ===");
  let foundMintable = false;
  for (let i = 1; i <= totalEvents; i++) {
    try {
      const info = await nft.getEventInfo(i);
      const remaining = info.maxTickets - info.ticketsMinted;
      if (remaining > 0n && info.active === true) {
        foundMintable = true;
        console.log(`Event #${i}: "${info.name}" — ${remaining.toString()} tickets remaining`);
        
        // Test mint for this specific event
        console.log(`\n🧪 Testing mint for Event #${i}...`);
        try {
          const tx = await nft.connect(organizer).mintTickets(i, 5);
          console.log("  ✅ Mint tx sent:", tx.hash);
          const receipt = await tx.wait();
          console.log("  ✅ Mint successful! Gas:", receipt.gasUsed.toString());
        } catch (e) {
          console.log("  ❌ Mint failed:", e.reason || e.message);
        }
      }
    } catch (e) {
      // Skip events that error
    }
  }
  
  if (!foundMintable) {
    console.log("❌ No active events with remaining capacity found.");
    console.log("Try creating a new event first.");
  }
  
  console.log("\n=== DEBUG COMPLETE ===");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });