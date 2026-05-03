//D:\uiChange\TILL_PROGREESS\Till_ProgressFYP\FYP\scripts\essential\deploy-full.ts



// import { ethers } from "hardhat";
// import fs from "fs";

// // ─────────────────────────────────────────────────────────────────────────────
// // CHANGES FROM ORIGINAL:
// //
// // 1. createEvent() now takes 4 args — added endTime (0 = no end time)
// // 2. grantOrganizerRole() — deployer needs ORGANIZER_ROLE to mint tickets
// // 3. grantValidatorRole() — deployer also acts as validator in local testing
// // 4. setMarketplaceAddress() — links NFT contract to marketplace
// //    (was missing from original — without this, marketplaceTransfer() reverts)
// // 5. Removed setMaxResalePrice() test call — organizer sets price at mint now
// // 6. Cleaner deployment summary at the end
// // ─────────────────────────────────────────────────────────────────────────────

// function serializeDeploymentInfo(info: any): any {
//   return JSON.parse(
//     JSON.stringify(info, (key, value) => {
//       if (typeof value === "bigint") return value.toString();
//       return value;
//     })
//   );
// }

// async function main() {
//   console.log("🚀 Starting BlockPass deployment...\n");

//   const [deployer] = await ethers.getSigners();
//   const provider   = ethers.provider;
//   const balance    = await provider.getBalance(deployer.address);

//   console.log(`📝 Deploying with account : ${deployer.address}`);
//   console.log(`💰 Deployer balance       : ${ethers.formatEther(balance)} ETH\n`);

//   // ── 1. Deploy BlockPassNFT ─────────────────────────────────────────────────
//   console.log("🛠  Deploying BlockPassNFT...");
//   const BlockPassNFTFactory = await ethers.getContractFactory("BlockPassNFT");
//   const blockPassNFT        = await BlockPassNFTFactory.deploy();
//   await blockPassNFT.waitForDeployment();
//   const nftAddress = await blockPassNFT.getAddress();
//   console.log(`✅ BlockPassNFT deployed to : ${nftAddress}`);

//   // ── 2. Deploy Marketplace ──────────────────────────────────────────────────
//   console.log("\n🛠  Deploying Marketplace...");
//   const MarketplaceFactory = await ethers.getContractFactory("Marketplace");
//   const marketplace        = await MarketplaceFactory.deploy(nftAddress);
//   await marketplace.waitForDeployment();
//   const marketplaceAddress = await marketplace.getAddress();
//   console.log(`✅ Marketplace deployed to  : ${marketplaceAddress}`);

//   // ── 3. Link contracts ──────────────────────────────────────────────────────
//   // IMPORTANT: Without this step, marketplaceTransfer() in the NFT contract
//   // will always revert with "Only marketplace".
//   console.log("\n🔗 Linking contracts...");
//   const linkTx = await blockPassNFT.setMarketplaceAddress(marketplaceAddress);
//   await linkTx.wait();
//   console.log(`✅ Marketplace address set on NFT contract`);

//   // ── 4. Grant roles ─────────────────────────────────────────────────────────
//   // In production: grant ORGANIZER_ROLE to each event organizer's wallet.
//   // In production: grant VALIDATOR_ROLE to each venue scanner wallet.
//   // For local testing: deployer gets both roles.
//   console.log("\n🔑 Granting roles to deployer (for local testing)...");

//   const grantOrgTx = await blockPassNFT.grantOrganizerRole(deployer.address);
//   await grantOrgTx.wait();
//   console.log(`✅ ORGANIZER_ROLE granted to deployer`);

//   const grantValTx = await blockPassNFT.grantValidatorRole(deployer.address);
//   await grantValTx.wait();
//   console.log(`✅ VALIDATOR_ROLE granted to deployer`);

//   // ── 5. Create a test event ─────────────────────────────────────────────────
//   // createEvent(eventId, maxTickets, maxResales, endTime)
//   // endTime = 0 means no end time restriction
//   const eventId   = 1;
//   const maxResales = 3;
//   const endTime    = 0; // 0 = no end time for testing

//   console.log(`\n🎪 Creating test event (ID: ${eventId})...`);
//   const createEventTx = await blockPassNFT.createEvent(
//     eventId,
//     100,        // max 100 tickets
//     maxResales,
//     endTime
//   );
//   await createEventTx.wait();
//   console.log(`✅ Event ${eventId} created`);

//   // ── 6. Mint test tickets ───────────────────────────────────────────────────
//   const ticketCount    = 2;
//   const maxResalePrice = ethers.parseEther("1.5"); // 1.5 ETH price cap

//   console.log(`\n🎫 Minting ${ticketCount} test tickets for event ${eventId}...`);
//   const mintTx = await blockPassNFT.mintTickets(
//     eventId,
//     deployer.address,
//     ticketCount,
//     maxResales,
//     maxResalePrice
//   );
//   await mintTx.wait();
//   console.log(`✅ Minted ${ticketCount} tickets (token IDs: 0 and 1)`);

//   // ── 7. Test marketplace listing ────────────────────────────────────────────
//   console.log(`\n🛒 Testing marketplace listing...`);

//   // Approve marketplace to take token 0
//   const approveTx = await blockPassNFT.approve(marketplaceAddress, 0);
//   await approveTx.wait();
//   console.log(`✅ Marketplace approved to transfer token 0`);

//   const listPrice = ethers.parseEther("0.8");
//   const listTx    = await marketplace.listTicket(0, listPrice);
//   await listTx.wait();
//   console.log(`✅ Token 0 listed at ${ethers.formatEther(listPrice)} ETH`);

//   // Verify listing details
//   const listing = await marketplace.getListing(0);
//   console.log(`\n📋 Listing details:`);
//   console.log(`   Seller : ${listing.seller}`);
//   console.log(`   Price  : ${ethers.formatEther(listing.price)} ETH`);
//   console.log(`   Active : ${listing.active}`);

//   // ── 8. Save deployment info ────────────────────────────────────────────────
//   const network        = await provider.getNetwork();
//   const latestTokenId  = await blockPassNFT.getLatestTokenId();

//   const deploymentInfo = {
//     blockPassNFT:     nftAddress,
//     marketplace:      marketplaceAddress,
//     deployer:         deployer.address,
//     network:          Number(network.chainId),
//     deploymentTime:   new Date().toISOString(),
//     roles: {
//       organizerRole: "granted to deployer",
//       validatorRole: "granted to deployer",
//     },
//     testEvent: {
//       eventId,
//       maxTickets:  100,
//       maxResales,
//       endTime,
//     },
//     testTickets: {
//       count:          Number(ticketCount),
//       latestTokenId:  latestTokenId.toString(),
//       maxResalePrice: ethers.formatEther(maxResalePrice) + " ETH",
//     },
//     transactions: {
//       linkTx:         linkTx.hash,
//       grantOrgTx:     grantOrgTx.hash,
//       grantValTx:     grantValTx.hash,
//       createEventTx:  createEventTx.hash,
//       mintTx:         mintTx.hash,
//       approveTx:      approveTx.hash,
//       listTx:         listTx.hash,
//     },
//   };

//   console.log("\n📦 Full deployment info:");
//   console.log(JSON.stringify(deploymentInfo, null, 2));

//   // Save deployment-info.json
//   const serialized = serializeDeploymentInfo(deploymentInfo);
//   fs.writeFileSync("./deployment-info.json", JSON.stringify(serialized, null, 2));
//   console.log("\n✅ Saved deployment-info.json");

//   // ── 9. Write backend .env ──────────────────────────────────────────────────
//   const backendEnv = `BLOCKPASS_NFT_ADDRESS=${nftAddress}
// MARKETPLACE_ADDRESS=${marketplaceAddress}
// RPC_URL=http://127.0.0.1:8545
// PORT=3001
// MONGODB_URI=mongodb://localhost:27017/blockpass
// JWT_SECRET=blockpass_jwt_secret_${Date.now()}
// QR_SECRET_KEY=blockpass_qr_secret_key_${Date.now()}
// VALIDATOR_PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
// FRONTEND_URL=http://localhost:3000
// ADMIN_WALLET=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
// `;
//   fs.writeFileSync("./backend/.env", backendEnv);
//   console.log("✅ Written backend/.env");

//   // ── 10. Write frontend .env.local ──────────────────────────────────────────
//   const frontendEnv = `VITE_APP_NFT_ADDRESS=${nftAddress}
// VITE_APP_MARKETPLACE_ADDRESS=${marketplaceAddress}
// VITE_APP_RPC_URL=http://127.0.0.1:8545
// VITE_BACKEND_URL=http://localhost:3001/api
// VITE_CHAIN_ID=31337
// `;
//   fs.writeFileSync("./frontend/.env.local", frontendEnv);
//   console.log("✅ Written frontend/.env.local");

//   // ── 11. Summary ────────────────────────────────────────────────────────────
//   console.log("\n" + "=".repeat(60));
//   console.log("🎉 Deployment complete!");
//   console.log("=".repeat(60));
//   console.log("\n📋 Contract addresses:");
//   console.log(`   BlockPassNFT : ${nftAddress}`);
//   console.log(`   Marketplace  : ${marketplaceAddress}`);
//   console.log("\n📋 Next steps:");
//   console.log("   1. Start MongoDB    : mongod");
//   console.log("   2. Start backend    : cd backend && npm start");
//   console.log("   3. Start frontend   : cd frontend && npm run dev");
//   console.log("   4. Open browser     : http://localhost:5173");
//   console.log("\n📋 To grant organizer role to a real organizer wallet:");
//   console.log(`   blockPassNFT.grantOrganizerRole("0xWALLET_ADDRESS")`);
//   console.log("\n📋 To grant validator role to a venue scanner wallet:");
//   console.log(`   blockPassNFT.grantValidatorRole("0xWALLET_ADDRESS")`);
// }

// main().catch((error) => {
//   console.error("❌ Deployment failed:", error);
//   process.exitCode = 1;
// });