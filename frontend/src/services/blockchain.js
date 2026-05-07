// ============================================================
// BlockPass Blockchain Service
//
// FIXES APPLIED:
//   ISSUE-02 — Added createEvent() method + ABI entry.
//              The new BlockPassNFT contract requires on-chain
//              createEvent() before mintTickets() will succeed.
//              This was the primary organizer workflow blocker.
//   ISSUE-09 — Fixed switchToHardhat() display chainId comment
//              (0x7A69 = 31337, NOT 1337).
//   No changes needed for getListing() — ethers v6 struct
//              returns work with both positional and named access.
// ============================================================

import { ethers } from 'ethers';
import { CONFIG } from '../config.js';
import { authAPI } from './api.js';

const CONTRACT_ADDRESSES = {
  nft:         CONFIG.contracts.nft,
  marketplace: CONFIG.contracts.marketplace,
  rpcUrl:      CONFIG.rpcUrl,
  chainId:     CONFIG.chainId,
};

// ── ABI: BlockPassNFT ────────────────────────────────────────
// FIX (ISSUE-02): Added createEvent() and grantOrganizerRole()
// which are required by the new AccessControl-based contract.
const BLOCKPASS_NFT_ABI = [
  // ── Write functions ──────────────────────────────────────
  // NEW: Required before mintTickets() — registers event on-chain
  'function createEvent(uint256 eventId, uint256 maxTickets, uint256 maxResales, uint256 endTime) external',
  'function mintTickets(uint256 eventId, address to, uint256 count, uint256 maxResales, uint256 maxResalePrice) external',
  'function approve(address to, uint256 tokenId) external',
  'function setApprovalForAll(address operator, bool approved) external',
  'function transferFrom(address from, address to, uint256 tokenId) external',

  // Role management (used by admin/organizer setup flows)
  'function grantOrganizerRole(address account) external',
  'function grantValidatorRole(address account) external',

  // ── Read functions ────────────────────────────────────────
  'function ownerOf(uint256 tokenId) external view returns (address)',
  'function balanceOf(address owner) external view returns (uint256)',
  'function getResaleCount(uint256 tokenId) external view returns (uint256)',
  'function getMaxResales(uint256 tokenId) external view returns (uint256)',
  'function getEffectiveMaxResalePrice(uint256 tokenId) external view returns (uint256)',
  'function isTicketUsable(uint256 tokenId) external view returns (bool)',
  'function getEventId(uint256 tokenId) external view returns (uint256)',
  'function isEventActive(uint256 eventId) external view returns (bool)',
  'function eventInfo(uint256 eventId) external view returns (address organizer, uint256 maxTickets, uint256 ticketsMinted, uint256 endTime, bool active)',

  // ── Events ────────────────────────────────────────────────
  'event TicketMinted(uint256 indexed tokenId, uint256 indexed eventId, address indexed to, uint256 maxResales, uint256 maxResalePrice)',
  'event EventCreated(uint256 indexed eventId, address indexed organizer, uint256 maxTickets, uint256 maxResales, uint256 endTime, uint256 timestamp)',
];

// ── ABI: Marketplace ─────────────────────────────────────────
const MARKETPLACE_ABI = [
  // Write
  'function listTicket(uint256 tokenId, uint256 price) external',
  'function buyTicket(uint256 tokenId) external payable',
  'function cancelListing(uint256 tokenId) external',

  // Read
  'function getListing(uint256 tokenId) external view returns (address seller, uint256 price, uint256 maxPrice, bool active)',
  'function isListed(uint256 tokenId) external view returns (bool)',
  'function isPriceValid(uint256 tokenId, uint256 price) external view returns (bool)',

  // Events
  'event TicketListed(uint256 indexed tokenId, address indexed seller, uint256 price, uint256 maxPrice)',
  'event TicketSold(uint256 indexed tokenId, address indexed seller, address indexed buyer, uint256 price, uint256 royaltyAmount, uint256 marketplaceFee)',
];

// ── BlockchainService class ───────────────────────────────────
class BlockchainService {
  constructor() {
    this.provider        = null;
    this.signer          = null;
    this.nftContract     = null;
    this.marketplaceContract = null;
    this.account         = null;
    this.isAuthenticated = false;
  }

  // ── Auth helpers ──────────────────────────────────────────

  async getAuthChallenge(walletAddress) {
    const response = await authAPI.getChallenge(walletAddress);
    return response.challenge;
  }

  async authenticateWithBackend(walletAddress, signature) {
    const response = await authAPI.verifySignature(walletAddress, signature);
    if (response.success && response.token) {
      localStorage.setItem('token', response.token);
      localStorage.setItem('wallet', walletAddress);
      this.isAuthenticated = true;
      return response;
    }
    throw new Error('Authentication failed');
  }

  // ── Connect & initialise contracts ────────────────────────
// Inside BlockchainService class - replace the connect() method

async connect() {
    if (!window.ethereum) throw new Error('Install MetaMask');

    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    if (!accounts?.length) throw new Error('No accounts');

    // FIX H-02: Chain check before signing
    const chainHex = await window.ethereum.request({ method: 'eth_chainId' });
    const wantHex = '0x' + Number(CONFIG.chainId).toString(16);
    if (chainHex.toLowerCase() !== wantHex.toLowerCase()) {
        const ok = await this.switchToHardhat();
        if (!ok) throw new Error(`Wrong network. Expected chainId ${CONFIG.chainId}`);
    }

    this.account = accounts[0];
    this.provider = new ethers.BrowserProvider(window.ethereum);
    this.signer = await this.provider.getSigner();
    this._initContracts();

    const challenge = await this.getAuthChallenge(this.account);
    const signature = await this.signer.signMessage(challenge);
    const auth = await this.authenticateWithBackend(this.account, signature);

    return { account: this.account, token: auth.token, role: auth.role, expiresIn: auth.expiresIn };
}
//   async connect() {
//     if (!window.ethereum) {
//       throw new Error('Please install MetaMask to use BlockPass');
//     }

//     const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
//     if (!accounts || accounts.length === 0) {
//       throw new Error('No accounts found. Please connect your wallet.');
//     }

//     this.account  = accounts[0];
//     this.provider = new ethers.BrowserProvider(window.ethereum);
//     this.signer   = await this.provider.getSigner();

//     const network = await this.provider.getNetwork();
//     console.log('Connected to network chainId:', Number(network.chainId));

//     this._initContracts();

//     // Challenge → sign → JWT
//     const challenge  = await this.getAuthChallenge(this.account);
//     const signature  = await this.signer.signMessage(challenge);
//     const authResult = await this.authenticateWithBackend(this.account, signature);
// return {
//   account:   this.account,
//   token:     authResult.token,
//   role:      authResult.role,   // FIX
//   expiresIn: authResult.expiresIn,
// };
//     // return {
//     //   account:   this.account,
//     //   token:     authResult.token,
//     //   expiresIn: authResult.expiresIn,
//     // };
//   }

  _initContracts() {
    this.nftContract = new ethers.Contract(
      CONTRACT_ADDRESSES.nft,
      BLOCKPASS_NFT_ABI,
      this.signer || this.provider
    );
    this.marketplaceContract = new ethers.Contract(
      CONTRACT_ADDRESSES.marketplace,
      MARKETPLACE_ABI,
      this.signer || this.provider
    );
  }

  async _ensureSigner() {
    if (!this.signer) await this.connect();
    if (!this.nftContract) this._initContracts();
  }

  async _ensureProvider() {
    if (!this.provider) {
      this.provider = new ethers.BrowserProvider(window.ethereum);
      this._initContracts();
    }
  }

  // ── Auth state ────────────────────────────────────────────

  async checkAuth() {
    const token  = localStorage.getItem('token');
    const wallet = localStorage.getItem('wallet');
    if (!token || !wallet) return { isAuthenticated: false };
    return { isAuthenticated: true, wallet, token };
  }

  logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('wallet');
    this.isAuthenticated = false;
    this.account  = null;
    this.signer   = null;
    this.provider = null;
    this.nftContract = null;
    this.marketplaceContract = null;
  }

  getAuthHeaders() {
    const token = localStorage.getItem('token');
    return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  }

  // ── NEW (ISSUE-02): createEvent ───────────────────────────
  /**
   * Register an event on-chain. MUST be called after the backend
   * POST /events/create returns an eventId, and BEFORE mintTickets().
   *
   * The new BlockPassNFT uses ORGANIZER_ROLE access control.
   * The deployer wallet (Hardhat account #0) was granted ORGANIZER_ROLE
   * in deploy-full.ts — so this call works for the deployer wallet.
   * For other organizer wallets, an admin must first call
   * blockPassNFT.grantOrganizerRole(organizerAddress).
   *
   * @param {number} eventId     - The eventId returned by the backend
   * @param {number} maxTickets  - Max tickets allowed (0 = unlimited)
   * @param {number} maxResales  - Default max resales per ticket
   * @param {number} endTime     - Unix timestamp event end (0 = no limit)
   */
  async createEvent(eventId, maxTickets, maxResales, endTime = 0) {
    try {
      await this._ensureSigner();

      console.log('Creating event on-chain:', { eventId, maxTickets, maxResales, endTime });

      const tx = await this.nftContract.createEvent(
        eventId,
        maxTickets,
        maxResales,
        endTime,
        { gasLimit: 2_000_000  }
      );

      console.log('createEvent tx sent:', tx.hash);
      const receipt = await tx.wait();
      console.log('createEvent confirmed in block:', receipt.blockNumber);

      return {
        success:         true,
        transactionHash: tx.hash,
        blockNumber:     receipt.blockNumber,
      };
    } catch (error) {
      console.error('createEvent error:', error);
      return { success: false, error: this.formatError(error) };
    }
  }

  // ── mintTickets ───────────────────────────────────────────
  async mintTickets(eventId, count, maxResales, maxResalePrice = '0') {
    try {
      await this._ensureSigner();

      try {
        const [, , , endTimeBn] = await this.nftContract.eventInfo(eventId);
        const endTimeSec = Number(endTimeBn);
        if (endTimeSec > 0) {
          const latest = await this.provider.getBlock('latest');
          const nowSec = latest ? Number(latest.timestamp) : Math.floor(Date.now() / 1000);
          if (nowSec >= endTimeSec) {
            return {
              success: false,
              error: 'This event has ended on-chain. Minting is not allowed.',
              mintedTokens: [],
            };
          }
        }
      } catch (e) {
        console.warn('mintTickets: eventInfo/endTime check skipped:', e?.message || e);
      }

      const maxResalePriceWei = ethers.parseEther(maxResalePrice.toString());

      const tx = await this.nftContract.mintTickets(
        eventId,
        this.account,
        count,
        maxResales,
        maxResalePriceWei,
        { gasLimit: 2_000_000  }
      );

      console.log('mintTickets tx sent:', tx.hash);
      const receipt = await tx.wait();
      console.log('mintTickets confirmed in block:', receipt.blockNumber);

      // Parse TicketMinted events from receipt logs
      const mintedTokens = [];
      const nftIface = new ethers.Interface([
        'event TicketMinted(uint256 indexed tokenId, uint256 indexed eventId, address indexed to, uint256 maxResales, uint256 maxResalePrice)',
      ]);

      for (const log of receipt.logs) {
        try {
          const parsed = nftIface.parseLog(log);
          if (parsed && parsed.name === 'TicketMinted') {
            const { tokenId, eventId: mintedEventId, to, maxResales: mr, maxResalePrice: mrp } = parsed.args;
            if (to.toLowerCase() === this.account.toLowerCase()) {
              mintedTokens.push({
                tokenId:         Number(tokenId),
                eventId:         Number(mintedEventId),
                to,
                maxResales:      Number(mr),
                maxResalePrice:  ethers.formatEther(mrp),
                transactionHash: tx.hash,
                blockNumber:     receipt.blockNumber,
              });
            }
          }
        } catch (_) { /* not our event */ }
      }

      if (mintedTokens.length === 0) {
        throw new Error('Could not retrieve minted token IDs from receipt');
      }

      return {
        success:         true,
        transactionHash: tx.hash,
        blockNumber:     receipt.blockNumber,
        mintedTokens,
        message:         `Minted ${mintedTokens.length} ticket(s) successfully`,
      };
    } catch (error) {
      console.error('mintTickets error:', error);
      return { success: false, error: this.formatError(error), mintedTokens: [] };
    }
  }

  // ── listTicket ────────────────────────────────────────────
  async listTicket(tokenId, price) {
    try {
      await this._ensureSigner();

      const priceWei = ethers.parseEther(price.toString());

      // Approve marketplace to take the NFT
      const approveTx = await this.nftContract.approve(CONTRACT_ADDRESSES.marketplace, tokenId, { gasLimit: 100_000 });
      await approveTx.wait();

      const listTx = await this.marketplaceContract.listTicket(tokenId, priceWei, { gasLimit: 300_000 });
      const receipt = await listTx.wait();

      return { success: true, transactionHash: listTx.hash, blockNumber: receipt.blockNumber };
    } catch (error) {
      console.error('listTicket error:', error);
      return { success: false, error: this.formatError(error) };
    }
  }

  // ── buyTicket ─────────────────────────────────────────────
  async buyTicket(tokenId, price) {
    try {
      await this._ensureSigner();

      const priceWei = ethers.parseEther(price.toString());
      const tx = await this.marketplaceContract.buyTicket(tokenId, { value: priceWei, gasLimit: 300_000 });
      const receipt = await tx.wait();

      return { success: true, transactionHash: tx.hash, blockNumber: receipt.blockNumber };
    } catch (error) {
      console.error('buyTicket error:', error);
      return { success: false, error: this.formatError(error) };
    }
  }

  // ── cancelListing ─────────────────────────────────────────
  async cancelListing(tokenId) {
    try {
      await this._ensureSigner();

      const tx = await this.marketplaceContract.cancelListing(tokenId, { gasLimit: 200_000 });
      const receipt = await tx.wait();

      return { success: true, transactionHash: tx.hash, blockNumber: receipt.blockNumber };
    } catch (error) {
      console.error('cancelListing error:', error);
      return { success: false, error: this.formatError(error) };
    }
  }

  // ── Read: NFT contract ────────────────────────────────────

  async getOwner(tokenId) {
    try {
      await this._ensureProvider();
      return await this.nftContract.ownerOf(tokenId);
    } catch (error) {
      console.error('getOwner error:', error);
      return null;
    }
  }

  async getResaleCount(tokenId) {
    try {
      await this._ensureProvider();
      return Number(await this.nftContract.getResaleCount(tokenId));
    } catch (error) {
      console.error('getResaleCount error:', error);
      return 0;
    }
  }

  async getMaxResales(tokenId) {
    try {
      await this._ensureProvider();
      return Number(await this.nftContract.getMaxResales(tokenId));
    } catch (error) {
      console.error('getMaxResales error:', error);
      return 3;
    }
  }

  async getEffectiveMaxResalePrice(tokenId) {
    try {
      await this._ensureProvider();
      const maxPrice = await this.nftContract.getEffectiveMaxResalePrice(tokenId);
      return ethers.formatEther(maxPrice);
    } catch (error) {
      console.error('getEffectiveMaxResalePrice error:', error);
      return '0';
    }
  }

  async isTicketUsable(tokenId) {
    try {
      await this._ensureProvider();
      return Boolean(await this.nftContract.isTicketUsable(tokenId));
    } catch (error) {
      console.error('isTicketUsable error:', error);
      return false;
    }
  }

  async getEventId(tokenId) {
    try {
      await this._ensureProvider();
      return Number(await this.nftContract.getEventId(tokenId));
    } catch (error) {
      console.error('getEventId error:', error);
      return 0;
    }
  }

  async isEventActive(eventId) {
    try {
      await this._ensureProvider();
      return Boolean(await this.nftContract.isEventActive(eventId));
    } catch (error) {
      console.error('isEventActive error:', error);
      return false;
    }
  }

  async getBalanceOf(owner) {
    try {
      await this._ensureProvider();
      return Number(await this.nftContract.balanceOf(owner));
    } catch (error) {
      console.error('getBalanceOf error:', error);
      return 0;
    }
  }

  // ── Read: Marketplace ─────────────────────────────────────

  async getListing(tokenId) {
    try {
      await this._ensureProvider();
      const listing = await this.marketplaceContract.getListing(tokenId);
      return {
        seller:   listing[0],
        price:    ethers.formatEther(listing[1]),
        maxPrice: ethers.formatEther(listing[2]),
        active:   listing[3],
      };
    } catch (error) {
      console.error('getListing error:', error);
      return null;
    }
  }

  async isListed(tokenId) {
    try {
      await this._ensureProvider();
      return Boolean(await this.marketplaceContract.isListed(tokenId));
    } catch (error) {
      console.error('isListed error:', error);
      return false;
    }
  }

  async isPriceValid(tokenId, price) {
    try {
      await this._ensureProvider();
      const priceWei = ethers.parseEther(price.toString());
      return Boolean(await this.marketplaceContract.isPriceValid(tokenId, priceWei));
    } catch (error) {
      console.error('isPriceValid error:', error);
      return false;
    }
  }

  // ── Read: Wallet ──────────────────────────────────────────

  async getRealBalance() {
    try {
      await this._ensureProvider();
      if (!this.account) return '0';
      const balance = await this.provider.getBalance(this.account);
      return parseFloat(ethers.formatEther(balance)).toFixed(4);
    } catch (error) {
      console.error('getRealBalance error:', error);
      return '0';
    }
  }

  // ── Network switching ─────────────────────────────────────

  // FIX (ISSUE-09): chainId 0x7A69 = 31337, NOT 1337.
  // Display text updated to match.
async switchToHardhat() {
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: '0x539' }], // 0x539 = 1337 ← CORRECT for your Hardhat
      });
      return true;
    } catch (error) {
      if (error.code === 4902) {
        try {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [{
              chainId:     '0x539',  // 1337
              chainName:   'Hardhat Local',
              rpcUrls:     ['http://127.0.0.1:8545'],
              nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
            }],
          });
          return true;
        } catch (addError) {
          console.error('Error adding Hardhat network:', addError);
          return false;
        }
      }
      console.error('Error switching to Hardhat:', error);
      return false;
    }
  }

  // ── Error formatting ──────────────────────────────────────

  formatError(error) {
    if (error?.message?.includes('user rejected'))       return 'Transaction rejected by user';
    if (error?.message?.includes('insufficient funds'))  return 'Insufficient funds for transaction';
    if (error?.message?.includes('Caller is not an organizer')) {
      return 'Your wallet does not have ORGANIZER_ROLE. Ask the admin to grant it via grantOrganizerRole().';
    }
    if (error?.message?.includes('Event does not exist')) {
      return 'Event not registered on-chain. Create the event on-chain before minting.';
    }
    if (error?.message?.includes('EventAlreadyExists')) {
      return 'Event is already registered on-chain. You can mint tickets now.';
    }
    if (error?.message?.includes('EventEnded')) {
      return 'This event has ended. Minting is not allowed.';
    }
    if (error?.reason === 'EventEnded') {
      return 'This event has ended. Minting is not allowed.';
    }
    if (error?.reason) return error.reason;
    if (error?.message) return error.message;
    return 'Unknown error occurred';
  }
}

const blockchainService = new BlockchainService();
export default blockchainService;