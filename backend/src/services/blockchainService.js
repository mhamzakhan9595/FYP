import { ethers } from 'ethers';
import dotenv from 'dotenv';
dotenv.config();

// ─────────────────────────────────────────────────────────────────────────────
// CHANGES FROM ORIGINAL:
//
// 1. Added markTicketUsed() method
//    WHY: verifyQR() was marking tickets as used in MongoDB but never calling
//    this on-chain. That meant the blockchain still showed the ticket as valid
//    after entry — a second scanner could let the same ticket in again.
//
// 2. Added getEventInfo() method
//    WHY: Useful for the listener and controllers to read event state on-chain.
//
// 3. Added markTicketUsed ABI entry to nftContract
//    WHY: Required for the new markTicketUsed() method to work.
//
// 4. Added signer support
//    WHY: Read-only provider cannot send transactions. markTicketUsed() is a
//    write operation — it needs a signer (private key) to pay gas and sign.
//    For local Hardhat: we use the first account's private key from .env.
//    IMPORTANT: In production, this would be the validator wallet's key.
// ─────────────────────────────────────────────────────────────────────────────

export const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);

// Signer is needed for write transactions (markTicketUsed)
// VALIDATOR_PRIVATE_KEY should be in backend/.env
// For local testing, Hardhat account #0 private key works fine
const getSigner = () => {
  if (!process.env.VALIDATOR_PRIVATE_KEY) {
    throw new Error('VALIDATOR_PRIVATE_KEY not set in .env — required for on-chain ticket marking');
  }
  return new ethers.Wallet(process.env.VALIDATOR_PRIVATE_KEY, provider);
};

class BlockchainService {
  constructor() {
    this.provider = provider;

    this.nftContract = new ethers.Contract(
      process.env.BLOCKPASS_NFT_ADDRESS,
      [
        // ── Read functions ──────────────────────────────────────────────────
        "function getResaleCount(uint256) view returns (uint256)",
        "function ownerOf(uint256) view returns (address)",
        "function isTicketUsable(uint256) view returns (bool)",
        "function getEffectiveMaxResalePrice(uint256) view returns (uint256)",
        "function getMaxResales(uint256) view returns (uint256)",
        "function getEventId(uint256) view returns (uint256)",
        "function isEventActive(uint256) view returns (bool)",
        "function name() view returns (string)",
        "function eventInfo(uint256) view returns (address organizer, uint256 maxTickets, uint256 ticketsMinted, uint256 endTime, bool active)",
// Add these to the nftContract ABI array in the constructor:
"function createEvent(uint256 eventId, uint256 maxTickets, uint256 maxResales, uint256 endTime)",
"function mintTickets(uint256 eventId, address to, uint256 count, uint256 maxResales, uint256 maxResalePrice)",
        // ── Write functions ─────────────────────────────────────────────────
        // NEW: needed for on-chain ticket finalization after QR scan
        // "function markTicketUsed(uint256 tokenId) external",
         "function markTicketUsed(uint256 tokenId) external",
    "function grantOrganizerRole(address account) external",
    "function grantValidatorRole(address account) external",
        "function markTicketUsed(uint256 tokenId) external",
      ],
      this.provider
    );

    this.marketplaceContract = new ethers.Contract(
      process.env.MARKETPLACE_ADDRESS,
      [
        "function getListing(uint256) view returns (address seller, uint256 price, uint256 maxPrice, bool active)",
        "function isListed(uint256) view returns (bool)"
      ],
      this.provider
    );
  }



// ── ADD THESE METHODS TO THE BlockchainService CLASS ────────────────────────

/**
 * Register an event on-chain.
 * Actual ABI: createEvent(uint256 eventId, uint256 maxTickets, uint256 maxResales, uint256 endTime)
 */
async createEvent(eventId, maxTickets, maxResales, endTime) {
  try {
    const signer = getSigner();
    const contractSigner = this.nftContract.connect(signer);
    
    // endTime is a unix timestamp. If not provided, default to 30 days from now.
    const effectiveEndTime = endTime || Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60;
    
    const tx = await contractSigner.createEvent(
      eventId,
      maxTickets,
      maxResales || 3,     // default: 3 max resales per ticket
      effectiveEndTime
    );
    const receipt = await tx.wait();
    console.log(`✅ Event ${eventId} registered on-chain. Tx: ${tx.hash}`);
    return receipt;
  } catch (error) {
    console.error(`❌ createEvent failed for event ${eventId}:`, error.message);
    throw error;
  }
}

/**
 * Mint tickets for an event.
 * Actual ABI: mintTickets(uint256 eventId, address to, uint256 count, uint256 maxResales, uint256 maxResalePrice)
 */
async mintTickets(eventId, to, count, maxResales, maxResalePrice) {
  try {
    const signer = getSigner();
    const contractSigner = this.nftContract.connect(signer);
    
    const tx = await contractSigner.mintTickets(
      eventId,
      to,
      count,
      maxResales || 3,          // default: 3 max resales
      maxResalePrice || 0       // default: 0 = unlimited resale price
    );
    const receipt = await tx.wait();
    console.log(`✅ Minted ${count} tickets for event ${eventId} to ${to}. Tx: ${tx.hash}`);
    return receipt;
  } catch (error) {
    console.error(`❌ mintTickets failed for event ${eventId}:`, error.message);
    throw error;
  }
}



  // ── Read methods ───────────────────────────────────────────────────────────
async grantOrganizerRole(wallet) {
  try {
    const signer = getSigner();
    const contractSigner = this.nftContract.connect(signer);

    const tx = await contractSigner.grantOrganizerRole(wallet);
    await tx.wait();

    console.log(`✅ ORGANIZER_ROLE granted on-chain to ${wallet}`);
    return true;
  } catch (error) {
    console.error(`❌ grantOrganizerRole failed for ${wallet}:`, error.message);
    throw error;
  }
}

async grantValidatorRole(wallet) {
  try {
    const signer = getSigner();
    const contractSigner = this.nftContract.connect(signer);

    const tx = await contractSigner.grantValidatorRole(wallet);
    await tx.wait();

    console.log(`✅ VALIDATOR_ROLE granted on-chain to ${wallet}`);
    return true;
  } catch (error) {
    console.error(`❌ grantValidatorRole failed for ${wallet}:`, error.message);
    throw error;
  }
}
  async getOwner(tokenId) {
    try {
      return await this.nftContract.ownerOf(tokenId);
    } catch (error) {
      console.error(`❌ getOwner failed for token ${tokenId}:`, error.message);
      throw error;
    }
  }

  async getResaleCount(tokenId) {
    try {
      return Number(await this.nftContract.getResaleCount(tokenId));
    } catch (error) {
      console.error(`❌ getResaleCount failed for token ${tokenId}:`, error.message);
      throw error;
    }
  }

  async isTicketUsable(tokenId) {
    try {
      return Boolean(await this.nftContract.isTicketUsable(tokenId));
    } catch (error) {
      console.error(`❌ isTicketUsable failed for token ${tokenId}:`, error.message);
      throw error;
    }
  }

  async getMaxResales(tokenId) {
    try {
      return Number(await this.nftContract.getMaxResales(tokenId));
    } catch (error) {
      console.error(`❌ getMaxResales failed for token ${tokenId}:`, error.message);
      throw error;
    }
  }

  async getEventId(tokenId) {
    try {
      return Number(await this.nftContract.getEventId(tokenId));
    } catch (error) {
      console.error(`❌ getEventId failed for token ${tokenId}:`, error.message);
      throw error;
    }
  }

  async getEventInfo(eventId) {
    try {
      const [organizer, maxTickets, ticketsMinted, endTime, active] =
        await this.nftContract.eventInfo(eventId);
      return {
        organizer,
        maxTickets:    Number(maxTickets),
        ticketsMinted: Number(ticketsMinted),
        endTime:       Number(endTime),
        active
      };
    } catch (error) {
      console.error(`❌ getEventInfo failed for event ${eventId}:`, error.message);
      throw error;
    }
  }

  async getListing(tokenId) {
    try {
      const [seller, price, maxPrice, active] =
        await this.marketplaceContract.getListing(tokenId);
      return {
        seller,
        price:    ethers.formatUnits(price, 'ether'),
        maxPrice: ethers.formatUnits(maxPrice, 'ether'),
        active
      };
    } catch (error) {
      console.error(`❌ getListing failed for token ${tokenId}:`, error.message);
      throw error;
    }
  }

  // ── Write methods ──────────────────────────────────────────────────────────

  /**
   * Mark a ticket as used on-chain. Called after QR verification succeeds.
   *
   * NEW METHOD — this was completely missing before.
   *
   * The signer must hold VALIDATOR_ROLE on the NFT contract.
   * For local testing: use the deployer private key (Hardhat account #0).
   * For production: use a dedicated validator wallet with only VALIDATOR_ROLE.
   *
   * @param {number|string} tokenId
   * @returns {object} transaction receipt
   */
  async markTicketUsed(tokenId) {
    try {
      const signer          = getSigner();
      const contractSigner  = this.nftContract.connect(signer);
      const tx              = await contractSigner.markTicketUsed(tokenId);
      const receipt         = await tx.wait();
      console.log(`✅ Ticket ${tokenId} marked as used on-chain. Tx: ${tx.hash}`);
      return receipt;
    } catch (error) {
      console.error(`❌ markTicketUsed failed for token ${tokenId}:`, error.message);
      throw error;
    }
  }
}

export default new BlockchainService();
