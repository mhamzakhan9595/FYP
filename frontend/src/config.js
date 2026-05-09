// ============================================================
// BlockPass Frontend Configuration
//
// FIX: ISSUE-09 — Changed fallback chainId from 1337 to 31337.
//      Hardhat's local network is chain ID 31337 (0x7A69).
//      1337 is the old Ganache default and causes MetaMask
//      to display "Wrong Network" and switchToHardhat() to
//      succeed on-chain but the UI to show wrong chain info.
//
// All env vars now use VITE_* prefix (see ISSUE-01 fix).
// ============================================================

export const CONFIG = {
  // Contract addresses — injected from .env.local at build time
  contracts: {
    nft: import.meta.env.VITE_NFT_ADDRESS || '0x5FbDB2315678afecb367f032d93F642f64180aa3',
    marketplace: import.meta.env.VITE_MARKETPLACE_ADDRESS || '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512',
  },

  // Network & backend
  backendUrl: import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001/api',
  rpcUrl: import.meta.env.VITE_RPC_URL || 'http://127.0.0.1:8545',

  // Hardhat default chain ID is 31337 (0x7a69)
  chainId: parseInt(import.meta.env.VITE_CHAIN_ID, 10) || 31337,

  /** Use `{hash}` placeholder, e.g. https://etherscan.io/tx/{hash} — empty hides explorer links. */
  explorerTxUrlTemplate: import.meta.env.VITE_EXPLORER_TX_URL || '',

  // API endpoint paths (appended to backendUrl by apiClient)
  api: {
    auth: {
      challenge: '/auth/challenge',
      verify:    '/auth/verify',
    },
    events: {
      create: '/events/create',
      list:   '/events/list',
      get:    '/events/:id',
    },
    tickets: {
      owned:   '/tickets/owned/:wallet',
      details: '/tickets/:tokenId',
      verify:  '/tickets/verify/:tokenId',
    },
    marketplace: {
      listings: '/marketplace/listings',
      listing:  '/marketplace/listing/:tokenId',
    },
    qr: {
      generate: '/qr/generate/:tokenId',
      verify:   '/qr/verify',
    },
  },
};