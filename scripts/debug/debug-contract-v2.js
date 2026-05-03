//D:\uiChange\TILL_PROGREESS\Till_ProgressFYP\FYP\scripts\debug\debug-contract-v2.js
const hre = require("hardhat");

async function main() {
  const deploymentInfo = require("../../deployment-info.json");
  const artifact = require("../../artifacts/contracts/BlockPassNFT.sol/BlockPassNFT.json");
  
  const nft = await hre.ethers.getContractAt(artifact.abi, deploymentInfo.blockPassNFT);
  const [admin, user, organizer] = await hre.ethers.getSigners();
  
  console.log("=== CONTRACT DEBUG V2 (Correct ABI) ===\n");
  console.log("NFT Contract:", nft.target || nft.address);
  console.log("Organizer:", organizer.address);
  
  // There's no eventCounter — use getLatestTokenId() to see if anything was minted
  console.log("\n=== CHECKING CONTRACT STATE ===");
  const latestTokenId = await nft.getLatestTokenId();
  console.log("Latest token ID:", latestTokenId.toString());
  
  // Try eventInfo with known event IDs
  console.log("\n=== CHECKING EVENTS ===");
  let foundAny = false;
  
  for (let eventId = 1; eventId <= 50; eventId++) {
    try {
      const info = await nft.eventInfo(eventId);
      // Returns: (organizer, maxTickets, ticketsMinted, endTime, active)
      if (info.maxTickets > 0n || info.organizer !== "0x0000000000000000000000000000000000000000") {
        foundAny = true;
        console.log(`\n✅ Event #${eventId} EXISTS:`);
        console.log("  Organizer:", info[0]);
        console.log("  Max Tickets:", info[1].toString());
        console.log("  Tickets Minted:", info[2].toString());
        console.log("  End Time:", new Date(Number(info[3]) * 1000).toISOString());
        console.log("  Active:", info[4]);
        
        const remaining = info[1] - info[2];
        console.log("  Remaining:", remaining.toString());
        
        // Check if this organizer's event
        const isOrganizerEvent = info[0].toLowerCase() === organizer.address.toLowerCase();
        console.log("  Is organizer's event:", isOrganizerEvent);
        
        if (remaining > 0n && info[4] === true && isOrganizerEvent) {
          console.log(`\n🧪 THIS EVENT IS MINTABLE! Trying mint...`);
          
          // CORRECT mintTickets signature:
          // mintTickets(eventId, to, count, maxResales, maxResalePrice)
          try {
            const tx = await nft.connect(organizer).mintTickets(
              eventId,
              organizer.address, // who gets the tickets
              5,                  // count
              3,                  // maxResales per ticket
              0                   // maxResalePrice (0 = unlimited)
            );
            console.log("  ✅ Mint tx sent:", tx.hash);
            const receipt = await tx.wait();
            console.log("  ✅ Mint confirmed! Block:", receipt.blockNumber);
            
            // Check updated state
            const updatedInfo = await nft.eventInfo(eventId);
            console.log("  New Tickets Minted:", updatedInfo[2].toString());
          } catch (e) {
            console.log("  ❌ Mint failed:", e.reason || e.message?.substring(0, 100));
          }
        }
      }
    } catch (e) {
      // Event ID doesn't exist — skip silently or break after 5 consecutive empties
      if (eventId > 5 && !foundAny) {
        console.log(`No events found up to ID ${eventId}, stopping search.`);
        break;
      }
    }
  }
  
  if (!foundAny) {
    console.log("\n❌ NO EVENTS FOUND ON-CHAIN");
    console.log("The event was never successfully registered with createEvent()");
    console.log("\nTo fix: Create a new event through the organizer flow,");
    console.log("have admin approve it, then register it on-chain.");
  }
  
  console.log("\n=== DEBUG COMPLETE ===");
}

main()
  .then(() => process.exit(0))
  .catch(error => {
    console.error("FATAL:", error);
    process.exit(1);
  });