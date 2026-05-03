//D:\uiChange\TILL_PROGREESS\Till_ProgressFYP\FYP\scripts\debug\inspect-contract.js
const hre = require("hardhat");

async function main() {
  const deploymentInfo = require("../../deployment-info.json");
  
  // Load the artifact directly
  const artifact = require("../../artifacts/contracts/BlockPassNFT.sol/BlockPassNFT.json");
  
  console.log("=== CONTRACT INTERFACE ===");
  console.log("Contract name:", artifact.contractName);
  console.log("\nFunctions in ABI:");
  
  artifact.abi
    .filter(item => item.type === "function")
    .forEach(func => {
      const inputs = func.inputs?.map(i => `${i.type} ${i.name}`).join(", ") || "";
      const outputs = func.outputs?.map(o => o.type).join(", ") || "void";
      console.log(`  ${func.name}(${inputs}) → ${outputs} [${func.stateMutability}]`);
    });
  
  // Now try attaching properly
  console.log("\n=== ATTACHING CONTRACT ===");
  const contract = await hre.ethers.getContractAt(artifact.abi, deploymentInfo.blockPassNFT);
  
  // Try different function names that might exist
  const possibleFunctions = [
    "eventCounter", "eventCount", "totalEvents", "getEventCount", 
    "nextEventId", "_eventCounter", "_eventIds", "eventIdCounter"
  ];
  
  console.log("\nTrying possible counter functions:");
  for (const fnName of possibleFunctions) {
    try {
      if (typeof contract[fnName] === "function") {
        const result = await contract[fnName]();
        console.log(`  ✅ ${fnName}() = ${result.toString()}`);
        break;
      } else {
        console.log(`  ❌ ${fnName} is not a function`);
      }
    } catch (e) {
      console.log(`  ❌ ${fnName}() threw: ${e.reason || e.message?.substring(0, 60)}`);
    }
  }
  
  // Also try getEventInfo if it exists
  console.log("\nTrying getEventInfo(1):");
  try {
    const info = await contract.getEventInfo(1);
    console.log("  ✅ Works! Data:", {
      name: info.name,
      maxTickets: info.maxTickets?.toString(),
      ticketsMinted: info.ticketsMinted?.toString(),
      active: info.active,
      status: info.status
    });
  } catch (e) {
    console.log(`  ❌ getEventInfo(1) threw: ${e.reason || e.message?.substring(0, 80)}`);
  }
}

main()
  .then(() => process.exit(0))
  .catch(error => {
    console.error(error);
    process.exit(1);
  });