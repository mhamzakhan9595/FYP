//D:\uiChange\TILL_PROGREESS\Till_ProgressFYP\FYP\scripts\essential\grant-roles.js
const hre = require("hardhat");

async function main() {
  const deploymentInfo = require("../../deployment-info.json");
  const artifact = require("../../artifacts/contracts/BlockPassNFT.sol/BlockPassNFT.json");
  
  const [admin, user, organizer] = await hre.ethers.getSigners();
  const nft = await hre.ethers.getContractAt(artifact.abi, deploymentInfo.blockPassNFT);
  
  console.log("=== GRANTING ROLES ===\n");
  
  // Check current roles
  console.log("Current state:");
  console.log("  Admin ORGANIZER_ROLE:", await nft.hasRole(await nft.ORGANIZER_ROLE(), admin.address));
  console.log("  Organizer ORGANIZER_ROLE:", await nft.hasRole(await nft.ORGANIZER_ROLE(), organizer.address));
  console.log("  User ORGANIZER_ROLE:", await nft.hasRole(await nft.ORGANIZER_ROLE(), user.address));
  
  // Grant ORGANIZER_ROLE to the organizer account
  if (!(await nft.hasRole(await nft.ORGANIZER_ROLE(), organizer.address))) {
    console.log("\nGranting ORGANIZER_ROLE to", organizer.address, "...");
    const tx = await nft.grantOrganizerRole(organizer.address);
    await tx.wait();
    console.log("✅ Granted!");
  } else {
    console.log("\n✅ Organizer already has the role");
  }
  
  // Also grant VALIDATOR_ROLE to admin (for QR validation)
  const validatorRole = await nft.VALIDATOR_ROLE();
  if (!(await nft.hasRole(validatorRole, admin.address))) {
    console.log("Granting VALIDATOR_ROLE to admin...");
    const tx = await nft.grantValidatorRole(admin.address);
    await tx.wait();
    console.log("✅ Granted!");
  } else {
    console.log("✅ Admin already has VALIDATOR_ROLE");
  }
  
  // Final state
  console.log("\nFinal state:");
  console.log("  Admin ORGANIZER_ROLE:", await nft.hasRole(await nft.ORGANIZER_ROLE(), admin.address));
  console.log("  Organizer ORGANIZER_ROLE:", await nft.hasRole(await nft.ORGANIZER_ROLE(), organizer.address));
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });