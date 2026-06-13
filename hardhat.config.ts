import "@nomicfoundation/hardhat-chai-matchers";
import "@nomicfoundation/hardhat-network-helpers";
import "@typechain/hardhat";
import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-chai-matchers";
const config: HardhatUserConfig = {
 solidity: {
  version: "0.8.28",
  settings: {
    optimizer: {
      enabled: true,
      runs: 200,
    },
    
  },

},

  networks: {
    hardhat: {
      chainId: 1337,  
    },
    localhost: {
      url: "http://127.0.0.1:8545",
      chainId: 1337,
    },
  },
  typechain: {
    outDir: "typechain-types",
    target: "ethers-v6",
  },
  // Cold compile + deploy can exceed Mocha’s default 40s on slower machines / Node 22.
  mocha: {
    timeout: 120_000,
  },
};

export default config;
