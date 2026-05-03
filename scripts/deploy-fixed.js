//D:\uiChange\TILL_PROGREESS\Till_ProgressFYP\FYP\scripts\essential\deploy-fixed.js
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
    console.log("🚀 Starting BlockPass deployment...\n");

    const [deployer] = await hre.ethers.getSigners();
    const provider = hre.ethers.provider;
    const balance = await provider.getBalance(deployer.address);

    console.log(`📝 Deploying with account : ${deployer.address}`);
    console.log(`💰 Deployer balance       : ${ethers.formatEther(balance)} ETH\n`);

    // ── 1. Deploy BlockPassNFT (with base URI parameter) ──
    console.log("🛠  Deploying BlockPassNFT...");
    const BlockPassNFTFactory = await hre.ethers.getContractFactory("BlockPassNFT");
    const baseURI = "ipfs://placeholder/";
    const blockPassNFT = await BlockPassNFTFactory.deploy(baseURI);
    await blockPassNFT.waitForDeployment();
    const nftAddress = await blockPassNFT.getAddress();
    console.log(`✅ BlockPassNFT deployed to : ${nftAddress}`);

    // ── 2. Deploy Marketplace ──
    console.log("\n🛠  Deploying Marketplace...");
    const MarketplaceFactory = await hre.ethers.getContractFactory("Marketplace");
    const marketplace = await MarketplaceFactory.deploy(nftAddress);
    await marketplace.waitForDeployment();
    const marketplaceAddress = await marketplace.getAddress();
    console.log(`✅ Marketplace deployed to  : ${marketplaceAddress}`);

    // ── 3. Link contracts ──
    console.log("\n🔗 Linking contracts...");
    const linkTx = await blockPassNFT.setMarketplaceAddress(marketplaceAddress);
    await linkTx.wait();
    console.log(`✅ Marketplace address set on NFT contract`);

    // ── 4. Grant roles to deployer ──
    console.log("\n🔑 Granting roles to deployer...");
    const grantOrgTx = await blockPassNFT.grantOrganizerRole(deployer.address);
    await grantOrgTx.wait();
    console.log(`✅ ORGANIZER_ROLE granted to deployer`);

    // REMOVED: grantValidatorRole - use event-scoped validators instead
    // const grantValTx = await blockPassNFT.grantValidatorRole(deployer.address);
    // await grantValTx.wait();

    // ── 5. Create a test event ──
    const eventId = 1;
    const maxResales = 3;
    const endTime = 0;

    console.log(`\n🎪 Creating test event (ID: ${eventId})...`);
    const createEventTx = await blockPassNFT.createEvent(eventId, 100, maxResales, endTime);
    await createEventTx.wait();
    console.log(`✅ Event ${eventId} created`);

    // ── 6. Mint test tickets ──
    const ticketCount = 2;
    const maxResalePrice = ethers.parseEther("1.5");

    console.log(`\n🎫 Minting ${ticketCount} test tickets for event ${eventId}...`);
    const mintTx = await blockPassNFT.mintTickets(
        eventId,
        deployer.address,
        ticketCount,
        maxResales,
        maxResalePrice
    );
    await mintTx.wait();
    console.log(`✅ Minted ${ticketCount} tickets`);

    // ── 7. Save deployment info (without getLatestTokenId) ──
    const network = await provider.getNetwork();
    
    // Get total minted count using totalMinted() instead
    let totalMinted = 0;
    try {
        totalMinted = await blockPassNFT.totalMinted();
        console.log(`📊 Total tokens minted: ${totalMinted}`);
    } catch (err) {
        console.log(`⚠️ Could not get total minted count: ${err.message}`);
    }

    const deploymentInfo = {
        blockPassNFT: nftAddress,
        marketplace: marketplaceAddress,
        deployer: deployer.address,
        network: Number(network.chainId),
        deploymentTime: new Date().toISOString(),
        testEvent: { 
            eventId, 
            maxTickets: 100, 
            maxResales, 
            endTime 
        },
        testTickets: { 
            count: ticketCount, 
            maxResalePrice: ethers.formatEther(maxResalePrice) 
        },
    };

    console.log("\n📦 Deployment info:");
    console.log(JSON.stringify(deploymentInfo, null, 2));

    fs.writeFileSync("./deployment-info.json", JSON.stringify(deploymentInfo, null, 2));
    console.log("\n✅ Saved deployment-info.json");

    // ── 8. Write backend .env ──
    const backendEnv = `BLOCKPASS_NFT_ADDRESS=${nftAddress}
MARKETPLACE_ADDRESS=${marketplaceAddress}
RPC_URL=http://127.0.0.1:8545
PORT=3001
MONGODB_URI=mongodb://localhost:27017/blockpass
JWT_SECRET=blockpass_jwt_secret_${Date.now()}_secure
ADMIN_PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
VALIDATOR_PRIVATE_KEY=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d
FRONTEND_URL=http://localhost:5173,http://localhost:3000
ADMIN_WALLET=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
SIWE_DOMAIN=localhost:5173
CHAIN_ID=1337
`;
    fs.writeFileSync("./backend/.env", backendEnv);
    console.log("✅ Written backend/.env");

    // ── 9. Write frontend .env.local ──
    const frontendEnv = `VITE_NFT_ADDRESS=${nftAddress}
VITE_MARKETPLACE_ADDRESS=${marketplaceAddress}
VITE_RPC_URL=http://127.0.0.1:8545
VITE_BACKEND_URL=http://localhost:3001/api
VITE_CHAIN_ID=1337
`;
    // Ensure frontend directory exists
    const frontendDir = "./frontend";
    if (!fs.existsSync(frontendDir)) {
        fs.mkdirSync(frontendDir, { recursive: true });
    }
    fs.writeFileSync("./frontend/.env.local", frontendEnv);
    console.log("✅ Written frontend/.env.local");

    console.log("\n" + "=".repeat(60));
    console.log("🎉 Deployment complete!");
    console.log("=".repeat(60));
    console.log("\n📋 Contract addresses:");
    console.log(`   BlockPassNFT : ${nftAddress}`);
    console.log(`   Marketplace  : ${marketplaceAddress}`);
    console.log("\n📋 Next steps:");
    console.log("   1. Start MongoDB    : mongod");
    console.log("   2. Start backend    : cd backend && npm start");
    console.log("   3. Start frontend   : cd frontend && npm run dev");
    console.log("   4. Open browser     : http://localhost:5173");
    console.log("\n📋 To grant event-scoped validator role:");
    console.log(`   await blockPassNFT.grantEventValidator(eventId, "0xWALLET_ADDRESS")`);
}

main().catch((error) => {
    console.error("❌ Deployment failed:", error);
    process.exitCode = 1;
});