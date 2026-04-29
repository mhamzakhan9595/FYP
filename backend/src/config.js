export const CONFIG = {
  contracts: {
    nft: process.env.BLOCKPASS_NFT_ADDRESS,
    marketplace: process.env.MARKETPLACE_ADDRESS,
    lazyMinting: process.env.LAZY_MINTING_ADDRESS,
  },
  rpcUrl: process.env.RPC_URL || 'http://127.0.0.1:8545',
  chainId: 31337, // Hardhat local network chain ID
};