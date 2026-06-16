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
import { pushTxRecord } from '../utils/txHistory.js';

const CONTRACT_ADDRESSES = {
  nft:         CONFIG.contracts.nft,
  marketplace: CONFIG.contracts.marketplace,
  rpcUrl:      CONFIG.rpcUrl,
  chainId:     CONFIG.chainId,
};

/** Keep in sync with `Marketplace.MAX_LIST_BATCH`. */
export const MARKETPLACE_MAX_LIST_BATCH = 150;

/** Keep in sync with `Marketplace.MAX_CANCEL_BATCH`. */
export const MARKETPLACE_MAX_CANCEL_BATCH = 80;

/** Keep in sync with `Marketplace.MAX_PRICE_UPDATE_BATCH`. */
export const MARKETPLACE_MAX_PRICE_UPDATE_BATCH = 80;
/** In-place batch price updates (with gas preview) require more than this many listings. */
export const MARKETPLACE_MIN_LISTINGS_FOR_PRICE_BATCH = 4;

/** Above this count we refuse legacy one-tx-per-ticket bulk listing (too slow). Use batch-capable Marketplace. */
export const LEGACY_BULK_LIST_MAX_TICKETS = 3;

/**
 * MetaMask `wallet_switchEthereumChain` / `wallet_addEthereumChain` requires an **unpadded**
 * `0x`-prefixed hex chainId. `ethers.toBeHex()` can return padded values (e.g. `0x0539` for
 * 1337), which MetaMask rejects with -32602.
 */
function chainIdToMetaMaskHex(chainId) {
  const n = BigInt(chainId);
  if (n <= 0n) throw new Error('chainId must be positive');
  return `0x${n.toString(16)}`;
}

function normalizeHexChainId(hex) {
  if (!hex || typeof hex !== 'string') return '';
  const h = hex.trim().toLowerCase();
  if (!h.startsWith('0x')) return '';
  try {
    return `0x${BigInt(h).toString(16)}`;
  } catch {
    return '';
  }
}

// ── ABI: BlockPassNFT ────────────────────────────────────────
// FIX (ISSUE-02): Added createEvent() and grantOrganizerRole()
// which are required by the new AccessControl-based contract.
const BLOCKPASS_NFT_ABI = [
  // ── Write functions ──────────────────────────────────────
  // NEW: Required before mintTickets() — registers event on-chain
  'function createEvent(uint256 eventId, uint256 maxTickets, uint256 maxResales, uint256 endTime) external',
  'function cancelEvent(uint256 eventId) external',
  'function mintTickets(uint256 eventId, address to, uint256 count, uint256 maxResales, uint256 maxResalePrice) external',
  'function approve(address to, uint256 tokenId) external',
  'function setApprovalForAll(address operator, bool approved) external',
  'function transferFrom(address from, address to, uint256 tokenId) external',

  // Role management (used by admin/organizer setup flows)
  'function grantOrganizerRole(address account) external',
  'function grantEventValidator(uint256 eventId, address validator) external',
  'function revokeEventValidator(uint256 eventId, address validator) external',

  // ── Read functions ────────────────────────────────────────
  'function ownerOf(uint256 tokenId) external view returns (address)',
  'function balanceOf(address owner) external view returns (uint256)',
  'function getApproved(uint256 tokenId) external view returns (address)',
  'function isApprovedForAll(address owner, address operator) external view returns (bool)',
  'function getResaleCount(uint256 tokenId) external view returns (uint256)',
  'function getMaxResales(uint256 tokenId) external view returns (uint256)',
  'function getEffectiveMaxResalePrice(uint256 tokenId) external view returns (uint256)',
  'function isTicketUsable(uint256 tokenId) external view returns (bool)',
  'function ticketUsed(uint256 tokenId) external view returns (bool)',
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
  'function listTicketsBatch(uint256[] tokenIds, uint256[] prices) external',
  'function buyTicket(uint256 tokenId) external payable',
  'function cancelListing(uint256 tokenId) external',
  'function batchCancelListings(uint256[] tokenIds) external',
  'function cancelListingsForCancelledEvent(uint256 eventId, uint256[] tokenIds) external',
  'function updateListingPrice(uint256 tokenId, uint256 newPrice) external',
  'function updateListingsPricesBatch(uint256[] tokenIds, uint256[] newPrices) external',
  'function withdraw() external',

  // Read
  'function MAX_CANCEL_BATCH() external view returns (uint256)',
  'function MAX_PRICE_UPDATE_BATCH() external view returns (uint256)',
  'function getListing(uint256 tokenId) external view returns (address seller, uint256 price, uint256 maxPrice, bool active)',
  'function isListed(uint256 tokenId) external view returns (bool)',
  'function isPriceValid(uint256 tokenId, uint256 price) external view returns (bool)',
  'function pendingWithdrawals(address payee) external view returns (uint256)',

  // Events
  'event TicketListed(uint256 indexed tokenId, address indexed seller, uint256 price, uint256 maxPrice)',
  'event TicketSold(uint256 indexed tokenId, address indexed seller, address indexed buyer, uint256 price, uint256 royaltyAmount, uint256 marketplaceFee)',
  'event EventListingCleanup(uint256 indexed eventId, address indexed initiatedBy, uint256 processedInTx)',
  'event ListingPriceUpdated(uint256 indexed tokenId, address indexed seller, uint256 newPrice, uint256 maxPriceCap)',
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
    const chainHex = normalizeHexChainId(await window.ethereum.request({ method: 'eth_chainId' }));
    const wantHex = chainIdToMetaMaskHex(CONFIG.chainId);
    if (chainHex !== wantHex) {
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
   * @param {number} maxResales  - Default max resales per ticket (must be ≥ 1 for marketplace listing)
   * @param {number} endTime     - Unix timestamp event end (0 = no limit)
   */
  async createEvent(eventId, maxTickets, maxResales, endTime = 0) {
    try {
      await this._ensureSigner();

      const mr = Number(maxResales);
      const safeMaxResales = Number.isFinite(mr) && mr > 0 ? Math.floor(mr) : 3;

      console.log('Creating event on-chain:', { eventId, maxTickets, maxResales: safeMaxResales, endTime });

      const tx = await this.nftContract.createEvent(
        eventId,
        maxTickets,
        safeMaxResales,
        endTime,
        { gasLimit: 2_000_000  }
      );

      console.log('createEvent tx sent:', tx.hash);
      const receipt = await tx.wait();
      console.log('createEvent confirmed in block:', receipt.blockNumber);

      pushTxRecord({ kind: 'create_event', hash: tx.hash, eventId });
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

  async grantEventValidator(eventId, validatorAddress) {
    try {
      await this._ensureSigner();
      const addr = ethers.getAddress(String(validatorAddress).trim());
      const tx = await this.nftContract.grantEventValidator(eventId, addr, { gasLimit: 220_000 });
      const receipt = await tx.wait();
      pushTxRecord({ kind: 'grant_event_validator', hash: tx.hash, eventId, validator: addr });
      return { success: true, transactionHash: tx.hash, blockNumber: receipt.blockNumber };
    } catch (error) {
      console.error('grantEventValidator error:', error);
      return { success: false, error: this.formatError(error) };
    }
  }

  async revokeEventValidator(eventId, validatorAddress) {
    try {
      await this._ensureSigner();
      const addr = ethers.getAddress(String(validatorAddress).trim());
      const tx = await this.nftContract.revokeEventValidator(eventId, addr, { gasLimit: 220_000 });
      const receipt = await tx.wait();
      pushTxRecord({ kind: 'revoke_event_validator', hash: tx.hash, eventId, validator: addr });
      return { success: true, transactionHash: tx.hash, blockNumber: receipt.blockNumber };
    } catch (error) {
      console.error('revokeEventValidator error:', error);
      return { success: false, error: this.formatError(error) };
    }
  }

  /**
   * On-chain event row: exists if organizer is non-zero; active is contract EventInfo.active (false after cancelEvent).
   */
  async getEventOnChainControl(eventId) {
    try {
      await this._ensureProvider();
      if (!this.nftContract) this._initContracts();
      const info = await this.nftContract.eventInfo(eventId);
      const organizer = info.organizer ?? info[0];
      const active = Boolean(info.active ?? info[4]);
      const exists =
        organizer != null &&
        String(organizer).toLowerCase() !== ethers.ZeroAddress.toLowerCase();
      return { exists, active, organizer };
    } catch (e) {
      console.warn('getEventOnChainControl', e?.message || e);
      return { exists: false, active: false, organizer: null };
    }
  }

  async cancelEventOnChain(eventId) {
    try {
      await this._ensureSigner();
      const id = Number(eventId);
      const tx = await this.nftContract.cancelEvent(id, { gasLimit: 220_000 });
      const receipt = await tx.wait();
      pushTxRecord({ kind: 'cancel_event', hash: tx.hash, eventId: id });
      return { success: true, transactionHash: tx.hash, blockNumber: receipt.blockNumber };
    } catch (error) {
      console.error('cancelEventOnChain error:', error);
      return { success: false, error: this.formatError(error) };
    }
  }

  /** Latest block gas limit with small safety margin (one tx cannot use 100% of block). */
  async _safeTxGasCeiling() {
    const block = await this.provider.getBlock('latest');
    const blockLimit = block?.gasLimit ? BigInt(block.gasLimit) : 30_000_000n;
    return (blockLimit * 95n) / 100n;
  }

  /** Flatten nested ethers / RPC errors for substring checks. */
  _flattenErrorText(error, depth = 0) {
    if (!error || depth > 8) return '';
    const bits = [
      error.message,
      error.shortMessage,
      error.reason,
      error?.info?.error?.message,
      error?.error?.message,
      typeof error?.data === 'string' ? error.data : null,
    ].filter(Boolean).map(String);
    const nested = error.error || error.cause || error.info?.error;
    return bits.join(' ') + (nested ? ` ${this._flattenErrorText(nested, depth + 1)}` : '');
  }

  /** True when the chain contract has no `listTicketsBatch` (old deployment / wrong address). */
  _isMissingBatchListingSupport(error) {
    const s = this._flattenErrorText(error).toLowerCase();
    return (
      s.includes('selector was not recognized') ||
      s.includes('function selector was not recognized') ||
      s.includes('no fallback function')
    );
  }

  /**
   * Detect whether connected Marketplace implements batch listing (cheap static probe).
   */
  async supportsMarketplaceListTicketsBatch() {
    try {
      await this._ensureProvider();
      if (!this.marketplaceContract) this._initContracts();
      await this.marketplaceContract.listTicketsBatch.staticCall([], []);
      return true;
    } catch (e) {
      if (this._isMissingBatchListingSupport(e)) return false;
      return true;
    }
  }

  /**
   * Gas / UX preview for bulk listing (batch or legacy). Does not send listing txs.
   */
  async previewBulkListTicketsGas(tokenIds, pricesAsEtherStrings) {
    try {
      await this._ensureSigner();
      const n = tokenIds.length;
      if (n === 0) return { ok: false, error: 'No tickets selected.' };
      if (n !== pricesAsEtherStrings.length) return { ok: false, error: 'Price count mismatch.' };

      const safeCeiling = await this._safeTxGasCeiling();
      const feeData = await this.provider.getFeeData();
      const gasPrice = feeData.gasPrice ?? feeData.maxFeePerGas ?? null;

      const batchSupported = await this.supportsMarketplaceListTicketsBatch();

      if (!batchSupported) {
        if (n > LEGACY_BULK_LIST_MAX_TICKETS) {
          return {
            ok: false,
            error:
              `This Marketplace contract does not support batch listing. Listing ${n} tickets one-by-one would need ${n} wallet confirmations, which we skip for selections larger than ${LEGACY_BULK_LIST_MAX_TICKETS}. ` +
              `Redeploy Marketplace from this project (with listTicketsBatch) and set VITE_MARKETPLACE_ADDRESS, or select at most ${LEGACY_BULK_LIST_MAX_TICKETS} tickets for bulk legacy listing.`,
          };
        }

        const t0 = Number(tokenIds[0]);
        const priceWei = ethers.parseEther(String(pricesAsEtherStrings[0]));
        const idsLegacy = tokenIds.map(Number);
        const approvalReady = await this._batchMarketplaceApprovalReady(idsLegacy).catch(() => false);
        const needsApprovalFirst = !approvalReady;

        let estimatedOne;
        if (approvalReady) {
          try {
            estimatedOne = await this.marketplaceContract.listTicket.estimateGas(t0, priceWei);
          } catch (estErr) {
            return {
              ok: false,
              error:
                this.formatError(estErr) ||
                'Could not estimate gas for listing. Check price, resale caps, and ownership.',
            };
          }
        } else {
          estimatedOne = 220_000n;
        }
        const gasLimitOne = (estimatedOne * 130n) / 100n + 80_000n;
        if (gasLimitOne > safeCeiling) {
          return {
            ok: false,
            error: 'Gas estimate for a single listing exceeds the network per-transaction ceiling.',
          };
        }
        let approxTotalFeeEth = null;
        if (gasPrice != null && gasPrice > 0n) {
          approxTotalFeeEth = ethers.formatEther(gasLimitOne * gasPrice * BigInt(n));
        }
        return {
          ok: true,
          mode: 'legacy',
          tickets: n,
          walletConfirmations: n,
          estimatedGasPerTx: estimatedOne.toString(),
          gasLimitWithBufferPerTx: gasLimitOne.toString(),
          safeGasCeiling: safeCeiling.toString(),
          exceedsBlockLimit: false,
          approxFeeEthPerTx:
            gasPrice != null && gasPrice > 0n ? ethers.formatEther(gasLimitOne * gasPrice) : null,
          approxTotalFeeEth,
          needsApprovalFirst,
          feeDetailNote: needsApprovalFirst
            ? 'You may approve the marketplace for your NFTs first (often one “approve all” transaction). Each listing is still its own confirmation.'
            : `No batch listing on this Marketplace — ${n} wallet confirmation(s) for ${n} ticket(s) (limit ${LEGACY_BULK_LIST_MAX_TICKETS}). Deploy Marketplace from this repo with listTicketsBatch for larger batches.`,
        };
      }

      const chunkSize = Math.min(n, MARKETPLACE_MAX_LIST_BATCH);
      const ids = tokenIds.slice(0, chunkSize).map(Number);
      const wei = pricesAsEtherStrings.slice(0, chunkSize).map((p) => ethers.parseEther(String(p)));

      const approvalReady = await this._batchMarketplaceApprovalReady(ids).catch(() => false);
      const needsApprovalFirst = !approvalReady;

      let estimated;
      if (approvalReady) {
        try {
          estimated = await this.marketplaceContract.listTicketsBatch.estimateGas(ids, wei);
        } catch (estErr) {
          if (this._isMissingBatchListingSupport(estErr)) {
            return {
              ok: false,
              error:
                n > LEGACY_BULK_LIST_MAX_TICKETS
                  ? `This Marketplace address does not support batch listing. For more than ${LEGACY_BULK_LIST_MAX_TICKETS} tickets, redeploy Marketplace from this project (with listTicketsBatch) and update VITE_MARKETPLACE_ADDRESS.`
                  : 'This Marketplace address does not support batch listing. Redeploy Marketplace from this project or fix VITE_MARKETPLACE_ADDRESS.',
            };
          }
          return {
            ok: false,
            error:
              this.formatError(estErr) ||
              'Could not estimate gas (simulation failed). Check price caps and ownership.',
          };
        }
      } else {
        estimated = 500_000n + BigInt(ids.length) * 240_000n;
      }

      let gasLimit = (estimated * 130n) / 100n + 120_000n;
      const exceedsBlockLimit = gasLimit > safeCeiling;
      let suggestedMaxTickets = null;
      if (exceedsBlockLimit && chunkSize > 1 && estimated > 0n) {
        suggestedMaxTickets = Number((safeCeiling * 9n * BigInt(chunkSize)) / (estimated * 10n));
        suggestedMaxTickets = Math.max(1, Math.min(suggestedMaxTickets, chunkSize - 1));
      } else if (exceedsBlockLimit) {
        suggestedMaxTickets = 1;
      }

      const batches = Math.ceil(n / MARKETPLACE_MAX_LIST_BATCH);
      let approxFeeEth = null;
      let approxTotalFeeEth = null;
      if (gasPrice != null && gasPrice > 0n) {
        approxFeeEth = ethers.formatEther(gasLimit * gasPrice);
        approxTotalFeeEth = ethers.formatEther(gasLimit * gasPrice * BigInt(batches));
      }

      return {
        ok: true,
        mode: 'batch',
        tickets: n,
        batches,
        ticketsFirstBatch: chunkSize,
        estimatedGas: estimated.toString(),
        gasLimitWithBuffer: gasLimit.toString(),
        safeGasCeiling: safeCeiling.toString(),
        exceedsBlockLimit,
        suggestedMaxTickets,
        approxFeeEth,
        approxTotalFeeEth,
        needsApprovalFirst,
        feeDetailNote: needsApprovalFirst
          ? 'You may need to approve the marketplace for all NFTs first (one transaction). Figures below are for listing batch(es) only.'
          : `Each batch lists up to ${MARKETPLACE_MAX_LIST_BATCH} tickets — ${batches} wallet confirmation(s) for ${n} ticket(s).`,
      };
    } catch (e) {
      console.error('previewBulkListTicketsGas:', e);
      return { ok: false, error: e?.message || 'Gas preview failed.' };
    }
  }

  /**
   * Gas preview for batch in-place listing price updates (same UX pattern as bulk listing).
   * Requires {@link MARKETPLACE_MIN_LISTINGS_FOR_PRICE_BATCH} or more listings — use one-by-one for smaller sets.
   */
  async previewBulkUpdateListingPricesGas(tokenIds, pricesAsEtherStrings) {
    try {
      await this._ensureSigner();
      const supported = await this.supportsMarketplacePriceUpdate();
      if (!supported) {
        return {
          ok: false,
          error:
            'This marketplace does not support in-place batch price updates. Use one-by-one updates or redeploy Marketplace with updateListingsPricesBatch.',
        };
      }
      const n = tokenIds.length;
      if (n < MARKETPLACE_MIN_LISTINGS_FOR_PRICE_BATCH) {
        return {
          ok: false,
          error: `Batch price updates with gas preview require at least ${MARKETPLACE_MIN_LISTINGS_FOR_PRICE_BATCH} listings (more than 3). Use one-by-one for smaller selections.`,
        };
      }
      if (n !== pricesAsEtherStrings.length) {
        return { ok: false, error: 'Price count mismatch.' };
      }

      const safeCeiling = await this._safeTxGasCeiling();
      const feeData = await this.provider.getFeeData();
      const gasPrice = feeData.gasPrice ?? feeData.maxFeePerGas ?? null;

      const chunkSize = Math.min(n, MARKETPLACE_MAX_PRICE_UPDATE_BATCH);
      const ids = tokenIds.slice(0, chunkSize).map((t) => BigInt(Number(t)));
      const wei = pricesAsEtherStrings.slice(0, chunkSize).map((p) => ethers.parseEther(String(p)));

      let estimated;
      try {
        estimated = await this.marketplaceContract.updateListingsPricesBatch.estimateGas(ids, wei);
      } catch (estErr) {
        return {
          ok: false,
          error:
            this.formatError(estErr) ||
            'Could not estimate gas (simulation failed). Check prices are within max resale caps.',
        };
      }

      let gasLimit = (estimated * 130n) / 100n + 80_000n;
      const exceedsBlockLimit = gasLimit > safeCeiling;
      let suggestedMaxTickets = null;
      if (exceedsBlockLimit && chunkSize > 1 && estimated > 0n) {
        suggestedMaxTickets = Number((safeCeiling * 9n * BigInt(chunkSize)) / (estimated * 10n));
        suggestedMaxTickets = Math.max(1, Math.min(suggestedMaxTickets, chunkSize - 1));
      } else if (exceedsBlockLimit) {
        suggestedMaxTickets = 1;
      }

      const batches = Math.ceil(n / MARKETPLACE_MAX_PRICE_UPDATE_BATCH);
      let approxFeeEth = null;
      let approxTotalFeeEth = null;
      if (gasPrice != null && gasPrice > 0n) {
        approxFeeEth = ethers.formatEther(gasLimit * gasPrice);
        approxTotalFeeEth = ethers.formatEther(gasLimit * gasPrice * BigInt(batches));
      }

      return {
        ok: true,
        mode: 'batch',
        tickets: n,
        batches,
        ticketsFirstBatch: chunkSize,
        estimatedGas: estimated.toString(),
        gasLimitWithBuffer: gasLimit.toString(),
        safeGasCeiling: safeCeiling.toString(),
        exceedsBlockLimit,
        suggestedMaxTickets,
        approxFeeEth,
        approxTotalFeeEth,
        needsApprovalFirst: false,
        feeDetailNote: `Each batch updates up to ${MARKETPLACE_MAX_PRICE_UPDATE_BATCH} prices — ${batches} wallet confirmation(s). In-place updates do not increase resale counters.`,
      };
    } catch (e) {
      console.error('previewBulkUpdateListingPricesGas:', e);
      return { ok: false, error: e?.message || 'Gas preview failed.' };
    }
  }

  /**
   * Simulate mint gas + approximate network fee for UI disclosure before signing.
   * Does not send a transaction.
   */
  async previewMintTicketsGas(eventId, count, maxResales, maxResalePrice = '0') {
    try {
      await this._ensureSigner();
      const countNum = Math.max(1, Math.floor(Number(count)));
      const maxResalePriceWei = ethers.parseEther(maxResalePrice.toString());

      const safeCeiling = await this._safeTxGasCeiling();

      let estimated = null;
      let gasLimit;
      try {
        estimated = await this.nftContract.mintTickets.estimateGas(
          eventId,
          this.account,
          countNum,
          maxResales,
          maxResalePriceWei
        );
        gasLimit = (estimated * 135n) / 100n + 50_000n;
      } catch (estErr) {
        return {
          ok: false,
          error: this.formatError(estErr) || 'Could not estimate gas (simulation failed). Check counts and contract state.',
        };
      }

      const gasFloor = 400_000n;
      if (gasLimit < gasFloor) gasLimit = gasFloor;

      const exceedsBlockLimit = gasLimit > safeCeiling;
      let suggestedMaxTickets = null;
      if (exceedsBlockLimit && countNum > 1 && estimated != null && estimated > 0n) {
        suggestedMaxTickets = Number((safeCeiling * 9n * BigInt(countNum)) / (estimated * 10n));
        suggestedMaxTickets = Math.max(1, Math.min(suggestedMaxTickets, countNum - 1));
      } else if (exceedsBlockLimit) {
        suggestedMaxTickets = 1;
      }

      const feeData = await this.provider.getFeeData();
      const gasPrice = feeData.gasPrice ?? feeData.maxFeePerGas ?? null;
      let approxFeeEth = null;
      if (gasPrice != null && gasPrice > 0n) {
        approxFeeEth = ethers.formatEther(gasLimit * gasPrice);
      }

      return {
        ok: true,
        count: countNum,
        estimatedGas: estimated.toString(),
        gasLimitWithBuffer: gasLimit.toString(),
        safeGasCeiling: safeCeiling.toString(),
        exceedsBlockLimit,
        suggestedMaxTickets,
        approxFeeEth,
        feeDetailNote:
          gasPrice != null
            ? 'Uses current gas price from your RPC — actual cost may vary slightly (EIP-1559, unused gas is refunded in part).'
            : 'Gas price unavailable from RPC — your wallet will show the exact fee before signing.',
      };
    } catch (e) {
      console.error('previewMintTicketsGas:', e);
      return { ok: false, error: e?.message || 'Gas preview failed.' };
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

      const countNum = Math.max(1, Math.floor(Number(count)));
      const safeCeiling = await this._safeTxGasCeiling();

      let estimated = null;
      let gasLimit;
      try {
        estimated = await this.nftContract.mintTickets.estimateGas(
          eventId,
          this.account,
          countNum,
          maxResales,
          maxResalePriceWei
        );
        gasLimit = (estimated * 135n) / 100n + 50_000n;
      } catch (estimateErr) {
        console.warn('mintTickets estimateGas failed, using heuristic:', estimateErr?.message || estimateErr);
        const base = 240_000n;
        const perMint = 155_000n;
        gasLimit = base + BigInt(countNum) * perMint;
      }

      const gasFloor = 400_000n;
      if (gasLimit < gasFloor) gasLimit = gasFloor;

      if (gasLimit > safeCeiling) {
        let suggested = 1;
        if (estimated != null && estimated > 0n && countNum > 1) {
          suggested = Number((safeCeiling * 9n * BigInt(countNum)) / (estimated * 10n));
          suggested = Math.max(1, Math.min(suggested, countNum - 1));
        } else {
          const base = 240_000n;
          const perMint = 155_000n;
          const approx = (safeCeiling > base + 60_000n)
            ? Number((safeCeiling - base - 60_000n) / perMint)
            : 1;
          suggested = Math.max(1, approx);
        }
        return {
          success: false,
          error:
            `This mint needs about ${gasLimit.toString()} gas units but the network allows about ${safeCeiling.toString()} gas per transaction (block limit). ` +
            `Mint fewer tickets per transaction — try about ${suggested} (or less), then run mint again for the rest.`,
          mintedTokens: [],
        };
      }

      const tx = await this.nftContract.mintTickets(
        eventId,
        this.account,
        countNum,
        maxResales,
        maxResalePriceWei,
        { gasLimit }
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

      pushTxRecord({ kind: 'mint_tickets', hash: tx.hash, eventId, count: mintedTokens.length });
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

  /**
   * Ensure marketplace can transfer tickets we list: prefer one-time setApprovalForAll
   * instead of approving every tokenId (avoids repeated MetaMask approval prompts when bulk listing).
   */
  async _ensureMarketplaceApprovedForListing(tokenId) {
    const marketplace = CONTRACT_ADDRESSES.marketplace;
    const approvedAll = await this.nftContract.isApprovedForAll(this.account, marketplace);
    if (approvedAll) return;

    const approvedAddr = await this.nftContract.getApproved(tokenId);
    if (approvedAddr && approvedAddr.toLowerCase() === marketplace.toLowerCase()) return;

    const tx = await this.nftContract.setApprovalForAll(marketplace, true, { gasLimit: 180_000 });
    await tx.wait();
  }

  /**
   * True if marketplace may transfer every tokenId from this wallet (approve-all or per-token approve each).
   */
  async _batchMarketplaceApprovalReady(tokenIds) {
    await this._ensureSigner();
    const marketplace = CONTRACT_ADDRESSES.marketplace;
    if (await this.nftContract.isApprovedForAll(this.account, marketplace)) return true;
    for (const rawId of tokenIds) {
      const id = Number(rawId);
      const approvedAddr = await this.nftContract.getApproved(id);
      if (!approvedAddr || approvedAddr.toLowerCase() !== marketplace.toLowerCase()) return false;
    }
    return true;
  }

  /**
   * Before listing many tokens: ensure marketplace can move each one (not only the first).
   * If anything lacks approval and we're not approved-for-all, sends setApprovalForAll once.
   */
  async _ensureMarketplaceApprovedForBatch(tokenIds) {
    await this._ensureSigner();
    const marketplace = CONTRACT_ADDRESSES.marketplace;
    if (await this.nftContract.isApprovedForAll(this.account, marketplace)) return;

    for (const rawId of tokenIds) {
      const id = Number(rawId);
      const approvedAddr = await this.nftContract.getApproved(id);
      if (!approvedAddr || approvedAddr.toLowerCase() !== marketplace.toLowerCase()) {
        const tx = await this.nftContract.setApprovalForAll(marketplace, true, { gasLimit: 180_000 });
        await tx.wait();
        return;
      }
    }
  }

  /** Whether wallet already allowed marketplace for all NFTs (no per-token approve needed). */
  async isMarketplaceApprovedForAll() {
    try {
      await this._ensureSigner();
      return await this.nftContract.isApprovedForAll(this.account, CONTRACT_ADDRESSES.marketplace);
    } catch (e) {
      console.warn('isMarketplaceApprovedForAll:', e?.message || e);
      return false;
    }
  }

  // ── listTicket ────────────────────────────────────────────
  async listTicket(tokenId, price) {
    try {
      await this._ensureSigner();

      const priceWei = ethers.parseEther(price.toString());

      await this._ensureMarketplaceApprovedForListing(tokenId);

      const listTx = await this.marketplaceContract.listTicket(tokenId, priceWei, { gasLimit: 300_000 });
      const receipt = await listTx.wait();

      pushTxRecord({ kind: 'list_ticket', hash: listTx.hash, tokenId });
      return { success: true, transactionHash: listTx.hash, blockNumber: receipt.blockNumber };
    } catch (error) {
      console.error('listTicket error:', error);
      return { success: false, error: this.formatError(error) };
    }
  }

  /**
   * List many tickets in one on-chain transaction (one MetaMask confirmation per chunk).
   * @param {number[]} tokenIds
   * @param {string[]} pricesAsEtherStrings same length as tokenIds
   */
  async listTicketsBatch(tokenIds, pricesAsEtherStrings) {
    try {
      await this._ensureSigner();
      const ids = tokenIds.map((x) => Number(x));
      const wei = pricesAsEtherStrings.map((p) => ethers.parseEther(String(p)));
      if (ids.length === 0) return { success: false, error: 'No tickets selected.' };
      if (ids.length !== wei.length) return { success: false, error: 'Price count mismatch.' };
      if (ids.length > MARKETPLACE_MAX_LIST_BATCH) {
        return {
          success: false,
          error: `At most ${MARKETPLACE_MAX_LIST_BATCH} tickets per transaction. The app will chunk larger selections.`,
        };
      }

      await this._ensureMarketplaceApprovedForBatch(ids);

      let gasLimit;
      try {
        const est = await this.marketplaceContract.listTicketsBatch.estimateGas(ids, wei);
        gasLimit = (est * 130n) / 100n + 120_000n;
      } catch (estErr) {
        console.warn('listTicketsBatch estimateGas:', estErr?.message || estErr);
        gasLimit = 500_000n + BigInt(ids.length) * 240_000n;
      }

      const safeCeiling = await this._safeTxGasCeiling();
      if (gasLimit > safeCeiling) {
        const suggested = Math.max(1, Math.floor(ids.length * Number(safeCeiling) / Number(gasLimit)) - 1);
        return {
          success: false,
          error: `This batch needs more gas than one transaction allows on this network. Try about ${suggested} tickets or fewer in one batch.`,
        };
      }

      const tx = await this.marketplaceContract.listTicketsBatch(ids, wei, { gasLimit });
      const receipt = await tx.wait();

      pushTxRecord({ kind: 'list_tickets_batch', hash: tx.hash, count: ids.length });
      return {
        success:           true,
        transactionHash:   tx.hash,
        blockNumber:       receipt.blockNumber,
        count:             ids.length,
      };
    } catch (error) {
      console.error('listTicketsBatch error:', error);
      return { success: false, error: this.formatError(error) };
    }
  }

  /**
   * Split large selections into multiple listTicketsBatch txs (still far fewer than one tx per ticket).
   * @param {(batchIndex: number, batchTotal: number) => void} [onChunkProgress] 1-based batch index
   */
  async listTicketsBatchChunked(tokenIds, pricesAsEtherStrings, onChunkProgress) {
    const hashes = [];
    try {
      const n = tokenIds.length;
      if (n === 0) return { success: false, error: 'No tickets selected.' };
      if (n !== pricesAsEtherStrings.length) return { success: false, error: 'Price count mismatch.' };

      await this._ensureSigner();

      const batchTotal = Math.ceil(n / MARKETPLACE_MAX_LIST_BATCH);
      let batchIndex = 0;

      for (let offset = 0; offset < n; offset += MARKETPLACE_MAX_LIST_BATCH) {
        batchIndex += 1;
        if (typeof onChunkProgress === 'function') {
          onChunkProgress(batchIndex, batchTotal);
        }

        const sliceIds = tokenIds.slice(offset, offset + MARKETPLACE_MAX_LIST_BATCH).map(Number);
        const slicePrices = pricesAsEtherStrings.slice(offset, offset + MARKETPLACE_MAX_LIST_BATCH);

        const r = await this.listTicketsBatch(sliceIds, slicePrices);
        if (!r.success) {
          return {
            success:           false,
            error:             r.error,
            transactionHashes: hashes,
            listedSoFar:       offset,
          };
        }
        hashes.push(r.transactionHash);
      }

      return {
        success:           true,
        transactionHashes: hashes,
        batchCount:        hashes.length,
      };
    } catch (error) {
      console.error('listTicketsBatchChunked error:', error);
      return {
        success:           false,
        error:             this.formatError(error),
        transactionHashes: hashes,
      };
    }
  }

  /**
   * One MetaMask confirmation per ticket (works on Marketplace without listTicketsBatch).
   */
  async listTicketsLegacySequential(tokenIds, pricesAsEtherStrings, onProgress) {
    const hashes = [];
    try {
      const n = tokenIds.length;
      if (n === 0) return { success: false, error: 'No tickets selected.' };
      if (n !== pricesAsEtherStrings.length) return { success: false, error: 'Price count mismatch.' };
      if (n > LEGACY_BULK_LIST_MAX_TICKETS) {
        return {
          success: false,
          error: `Legacy one-by-one listing is limited to ${LEGACY_BULK_LIST_MAX_TICKETS} ticket(s). Use a Marketplace contract with listTicketsBatch for larger selections.`,
        };
      }

      await this._ensureSigner();
      await this._ensureMarketplaceApprovedForListing(Number(tokenIds[0]));

      for (let i = 0; i < n; i++) {
        if (typeof onProgress === 'function') {
          onProgress(i + 1, n);
        }
        const r = await this.listTicket(tokenIds[i], pricesAsEtherStrings[i]);
        if (!r.success) {
          return {
            success:           false,
            error:             r.error,
            transactionHashes: hashes,
            listedSoFar:       i,
            mode:              'legacy',
          };
        }
        hashes.push(r.transactionHash);
      }

      return {
        success:           true,
        transactionHashes: hashes,
        batchCount:        hashes.length,
        mode:              'legacy',
      };
    } catch (error) {
      console.error('listTicketsLegacySequential error:', error);
      return {
        success:           false,
        error:             this.formatError(error),
        transactionHashes: hashes,
        mode:              'legacy',
      };
    }
  }

  // ── buyTicket ─────────────────────────────────────────────
  async buyTicket(tokenId, price) {
    try {
      await this._ensureSigner();

      const priceWei = ethers.parseEther(price.toString());
      const tx = await this.marketplaceContract.buyTicket(tokenId, { value: priceWei, gasLimit: 300_000 });
      const receipt = await tx.wait();

      pushTxRecord({ kind: 'buy_ticket', hash: tx.hash, tokenId, price: String(price) });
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

      pushTxRecord({ kind: 'cancel_listing', hash: tx.hash, tokenId });
      return { success: true, transactionHash: tx.hash, blockNumber: receipt.blockNumber };
    } catch (error) {
      console.error('cancelListing error:', error);
      return { success: false, error: this.formatError(error) };
    }
  }

  async supportsMarketplaceBatchCancel() {
    try {
      await this._ensureProvider();
      if (!this.marketplaceContract) this._initContracts();
      const v = await this.marketplaceContract.MAX_CANCEL_BATCH();
      return Number(v) > 0;
    } catch {
      return false;
    }
  }

  async supportsMarketplacePriceUpdate() {
    try {
      await this._ensureProvider();
      if (!this.marketplaceContract) this._initContracts();
      const v = await this.marketplaceContract.MAX_PRICE_UPDATE_BATCH();
      return Number(v) > 0;
    } catch {
      return false;
    }
  }

  async batchCancelListings(tokenIds) {
    try {
      await this._ensureSigner();
      const ids = tokenIds.map((t) => BigInt(Number(t)));
      if (ids.length === 0) return { success: false, error: 'No token IDs' };
      const gasLimit = 220_000n + 95_000n * BigInt(ids.length);
      const tx = await this.marketplaceContract.batchCancelListings(ids, { gasLimit });
      const receipt = await tx.wait();
      pushTxRecord({ kind: 'batch_cancel_listings', hash: tx.hash, count: ids.length });
      return { success: true, transactionHash: tx.hash, blockNumber: receipt.blockNumber };
    } catch (error) {
      console.error('batchCancelListings error:', error);
      return { success: false, error: this.formatError(error) };
    }
  }

  /**
   * Seller: chunked batch cancel (same semantics as repeated cancelListing).
   * @param {(batchIndex: number, batchTotal: number) => void} [onChunkProgress] 1-based
   */
  async batchCancelListingsChunked(tokenIds, onChunkProgress) {
    const supported = await this.supportsMarketplaceBatchCancel();
    if (!supported) {
      return {
        success: false,
        error:
          'This marketplace contract does not support batch delist. Redeploy Marketplace from the latest repo or cancel one-by-one.',
      };
    }
    const n = tokenIds.length;
    if (n === 0) return { success: true, transactionHashes: [], batchCount: 0 };
    const batchTotal = Math.ceil(n / MARKETPLACE_MAX_CANCEL_BATCH);
    const hashes = [];
    let batchIdx = 0;
    for (let off = 0; off < n; off += MARKETPLACE_MAX_CANCEL_BATCH) {
      batchIdx += 1;
      onChunkProgress?.(batchIdx, batchTotal);
      const slice = tokenIds.slice(off, off + MARKETPLACE_MAX_CANCEL_BATCH).map(Number);
      const r = await this.batchCancelListings(slice);
      if (!r.success) return { success: false, error: r.error, transactionHashes: hashes, failedAtBatch: batchIdx };
      hashes.push(r.transactionHash);
    }
    return { success: true, transactionHashes: hashes, batchCount: hashes.length };
  }

  async updateListingPrice(tokenId, priceEth) {
    try {
      await this._ensureSigner();
      const wei = ethers.parseEther(String(priceEth));
      const tx = await this.marketplaceContract.updateListingPrice(Number(tokenId), wei, { gasLimit: 200_000 });
      const receipt = await tx.wait();
      pushTxRecord({ kind: 'update_listing_price', hash: tx.hash, tokenId: Number(tokenId) });
      return { success: true, transactionHash: tx.hash, blockNumber: receipt.blockNumber };
    } catch (error) {
      console.error('updateListingPrice error:', error);
      return { success: false, error: this.formatError(error) };
    }
  }

  async updateListingsPricesBatch(tokenIds, pricesAsEtherStrings) {
    try {
      await this._ensureSigner();
      const ids = tokenIds.map((t) => BigInt(Number(t)));
      const wei = pricesAsEtherStrings.map((p) => ethers.parseEther(String(p)));
      if (ids.length === 0) return { success: false, error: 'No token IDs' };
      const gasLimit = 200_000n + 85_000n * BigInt(ids.length);
      const tx = await this.marketplaceContract.updateListingsPricesBatch(ids, wei, { gasLimit });
      const receipt = await tx.wait();
      pushTxRecord({ kind: 'update_listings_prices_batch', hash: tx.hash, count: ids.length });
      return { success: true, transactionHash: tx.hash, blockNumber: receipt.blockNumber };
    } catch (error) {
      console.error('updateListingsPricesBatch error:', error);
      return { success: false, error: this.formatError(error) };
    }
  }

  async updateListingsPricesBatchChunked(tokenIds, pricesAsEtherStrings, onChunkProgress) {
    const supported = await this.supportsMarketplacePriceUpdate();
    if (!supported) {
      return {
        success: false,
        error:
          'This marketplace does not support in-place price updates. Deploy the latest Marketplace contract.',
      };
    }
    const n = tokenIds.length;
    if (n === 0) return { success: true, transactionHashes: [], batchCount: 0 };
    if (n !== pricesAsEtherStrings.length) {
      return { success: false, error: 'Price count must match token count' };
    }
    const batchTotal = Math.ceil(n / MARKETPLACE_MAX_PRICE_UPDATE_BATCH);
    const hashes = [];
    let batchIdx = 0;
    for (let off = 0; off < n; off += MARKETPLACE_MAX_PRICE_UPDATE_BATCH) {
      batchIdx += 1;
      onChunkProgress?.(batchIdx, batchTotal);
      const sliceIds = tokenIds.slice(off, off + MARKETPLACE_MAX_PRICE_UPDATE_BATCH).map(Number);
      const slicePrices = pricesAsEtherStrings.slice(off, off + MARKETPLACE_MAX_PRICE_UPDATE_BATCH);
      const r = await this.updateListingsPricesBatch(sliceIds, slicePrices);
      if (!r.success) return { success: false, error: r.error, transactionHashes: hashes, failedAtBatch: batchIdx };
      hashes.push(r.transactionHash);
    }
    return { success: true, transactionHashes: hashes, batchCount: hashes.length };
  }

  /**
   * One tx per row — for partial success reporting when a batch would revert mid-loop.
   */
  async updateListingPricesSequential(tokenPricePairs, onProgress) {
    const succeeded = [];
    const failed = [];
    let i = 0;
    for (const { tokenId, price } of tokenPricePairs) {
      i += 1;
      onProgress?.(i, tokenPricePairs.length, tokenId);
      const r = await this.smartUpdateListingPrice(tokenId, price);
      if (r.success) succeeded.push(Number(tokenId));
      else failed.push({ tokenId: Number(tokenId), error: r.error || 'Unknown error' });
    }
    return { succeeded, failed };
  }

  /**
   * Legacy: two transactions; resaleCount unchanged (escrow return + list both skip counter).
   */
  async replaceListingPriceCancelRelist(tokenId, priceEth) {
    const c = await this.cancelListing(tokenId);
    if (!c.success) return c;
    return this.listTicket(tokenId, priceEth);
  }

  /** Prefer single-tx price edit; fall back to cancel + relist on older deployments. */
  async smartUpdateListingPrice(tokenId, priceEth) {
    if (await this.supportsMarketplacePriceUpdate()) {
      return this.updateListingPrice(tokenId, priceEth);
    }
    return this.replaceListingPriceCancelRelist(tokenId, priceEth);
  }

  async cancelListingsForCancelledEvent(eventId, tokenIds) {
    try {
      await this._ensureSigner();
      const ids = tokenIds.map((t) => BigInt(Number(t)));
      if (ids.length === 0) return { success: false, error: 'No token IDs' };
      const gasLimit = 280_000n + 100_000n * BigInt(ids.length);
      const tx = await this.marketplaceContract.cancelListingsForCancelledEvent(Number(eventId), ids, {
        gasLimit,
      });
      const receipt = await tx.wait();
      pushTxRecord({
        kind: 'cancel_listings_event_cleanup',
        hash: tx.hash,
        eventId: Number(eventId),
        count: ids.length,
      });
      return { success: true, transactionHash: tx.hash, blockNumber: receipt.blockNumber };
    } catch (error) {
      console.error('cancelListingsForCancelledEvent error:', error);
      return { success: false, error: this.formatError(error) };
    }
  }

  /**
   * Organizer / NFT admin: return escrowed listings for a cancelled event (chunked).
   */
  async cancelListingsForCancelledEventChunked(eventId, tokenIds, onChunkProgress) {
    const supported = await this.supportsMarketplaceBatchCancel();
    if (!supported) {
      return {
        success: false,
        error:
          'This marketplace contract does not support event-scoped cleanup. Deploy the updated Marketplace contract.',
      };
    }
    const n = tokenIds.length;
    if (n === 0) return { success: true, transactionHashes: [], batchCount: 0 };
    const batchTotal = Math.ceil(n / MARKETPLACE_MAX_CANCEL_BATCH);
    const hashes = [];
    let batchIdx = 0;
    for (let off = 0; off < n; off += MARKETPLACE_MAX_CANCEL_BATCH) {
      batchIdx += 1;
      onChunkProgress?.(batchIdx, batchTotal);
      const slice = tokenIds.slice(off, off + MARKETPLACE_MAX_CANCEL_BATCH).map(Number);
      const r = await this.cancelListingsForCancelledEvent(eventId, slice);
      if (!r.success) return { success: false, error: r.error, transactionHashes: hashes, failedAtBatch: batchIdx };
      hashes.push(r.transactionHash);
    }
    return { success: true, transactionHashes: hashes, batchCount: hashes.length };
  }

  async getMarketplacePendingWithdrawalEth() {
    try {
      await this._ensureSigner();
      const w = await this.marketplaceContract.pendingWithdrawals(this.account);
      return ethers.formatEther(w);
    } catch (e) {
      console.warn('getMarketplacePendingWithdrawalEth', e?.message || e);
      return '0';
    }
  }

  async withdrawMarketplaceProceeds() {
    try {
      await this._ensureSigner();
      const tx = await this.marketplaceContract.withdraw({ gasLimit: 220_000 });
      const receipt = await tx.wait();
      pushTxRecord({ kind: 'marketplace_withdraw', hash: tx.hash });
      return { success: true, transactionHash: tx.hash, blockNumber: receipt.blockNumber };
    } catch (error) {
      console.error('withdraw error:', error);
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

  async ticketUsed(tokenId) {
    try {
      await this._ensureProvider();
      return Boolean(await this.nftContract.ticketUsed(tokenId));
    } catch (error) {
      console.error('ticketUsed error:', error);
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
    const chainHex = chainIdToMetaMaskHex(CONFIG.chainId);
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: chainHex }],
      });
      return true;
    } catch (error) {
      if (error.code === 4902) {
        try {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [{
              chainId:     chainHex,
              chainName:   'Local dev',
              rpcUrls:     [CONFIG.rpcUrl || 'http://127.0.0.1:8545'],
              nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
            }],
          });
          return true;
        } catch (addError) {
          console.error('Error adding network:', addError);
          return false;
        }
      }
      console.error('Error switching chain:', error);
      return false;
    }
  }

  /** Extract revert data hex prefixes from nested ethers CALL_EXCEPTION payloads. */
  _collectRevertSelectors(error, depth = 0) {
    if (!error || depth > 8) return [];
    const out = [];
    const pushSel = (v) => {
      if (typeof v === 'string' && v.startsWith('0x') && v.length >= 10) {
        out.push(v.slice(0, 10).toLowerCase());
      }
    };
    pushSel(error.data);
    pushSel(error.info?.error?.data);
    pushSel(error.error?.data);
    [error.error, error.cause, error.info?.error].filter(Boolean).forEach((n) => {
      out.push(...this._collectRevertSelectors(n, depth + 1));
    });
    return [...new Set(out)];
  }

  /** BlockPassNFT custom errors → readable messages (selectors from Solidity). */
  _messageFromBlockPassRevertSelector(sel) {
    const map = {
      // EventNotExists()
      '0x6c42a8a0':
        'This event ID is not registered on-chain on the current NFT contract (EventNotExists). After a redeploy, use “Register on-chain” / createEvent for this event before minting.',
      // NotOrganizer()
      '0x8f40e9c4':
        'Your wallet does not have organizer permission on this NFT contract (NotOrganizer). Ask an admin to call grantOrganizerRole.',
      // NotEventOrganizer()
      '0x76ca2c88':
        'Only this event’s on-chain organizer (or admin) can mint these tickets (NotEventOrganizer).',
      // SupplyExceeded()
      '0x7d3d8249':
        'Mint would exceed this event’s maximum ticket supply on-chain (SupplyExceeded).',
      // EventInactive()
      '0x9fe5276f': 'This event is inactive on-chain (EventInactive).',
      // EventEnded()
      '0x1963c37d': 'This event has ended on-chain (EventEnded). Minting is not allowed.',
      // EventAlreadyExists()
      '0x4659b7ce': 'This event ID already exists on-chain (EventAlreadyExists).',
      // ERC721InsufficientApproval (OZ): marketplace cannot transfer this token until approved.
      '0x177e802f':
        'The marketplace is not approved to move every NFT in this batch (ERC721InsufficientApproval). Sign “approve all” for this NFT contract when prompted, or approve each token.',
    };
    return map[sel] || null;
  }

  async getMarketplacePendingWithdrawalEth(address) {
    try {
      await this._ensureProvider();
      const addr = address || this.account;
      if (!addr) return '0.0000';
      const balWei = await this.marketplaceContract.pendingWithdrawals(addr);
      return ethers.formatEther(balWei);
    } catch (e) {
      console.error('getMarketplacePendingWithdrawalEth error:', e);
      return '0.0000';
    }
  }

  async withdrawMarketplaceProceeds() {
    await this._ensureSigner();
    console.log('Withdrawing marketplace proceeds...');
    const tx = await this.marketplaceContract.withdraw({ gasLimit: 500000 });
    console.log('Withdraw tx sent:', tx.hash);
    const receipt = await tx.wait();
    console.log('Withdraw tx confirmed');
    return receipt;
  }

  // ── Error formatting ──────────────────────────────────────

  formatError(error) {
    if (this._isMissingBatchListingSupport(error)) {
      return (
        'This Marketplace contract does not implement batch listing (function not found on-chain). ' +
        'Redeploy Marketplace from this repo and set VITE_MARKETPLACE_ADDRESS to the new address, ' +
        'or list tickets one at a time from each card.'
      );
    }
    for (const sel of this._collectRevertSelectors(error)) {
      const custom = this._messageFromBlockPassRevertSelector(sel);
      if (custom) return custom;
    }
    if (error?.message?.includes('user rejected'))       return 'Transaction rejected by user';
    if (error?.message?.includes('insufficient funds'))  return 'Insufficient funds for transaction';
    if (/ran out of gas|out of gas/i.test(String(error?.message || ''))) {
      return 'Transaction ran out of gas. Try minting fewer tickets in one batch (for example 10–25), then mint again.';
    }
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