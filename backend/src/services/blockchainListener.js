import { ethers } from 'ethers';
import dotenv from 'dotenv';
import crypto from 'crypto';
import Event from '../models/Event.js';
import Ticket from '../models/Ticket.js';
import Listing from '../models/Listing.js';
import ProcessedEvent from '../models/ProcessedEvent.js';
import SystemState from '../models/SystemState.js';
import blockchainService, { provider } from './blockchainService.js';

dotenv.config();

const BATCH_SIZE = 1000;
const CURSOR_KEY = 'lastProcessedBlock';

// Full ABIs for proper event parsing
const NFT_ABI = [
  "event TicketMinted(uint256 indexed tokenId, uint256 indexed eventId, address indexed to, uint256 maxResales, uint256 maxResalePrice)",
  "event TicketTransferred(uint256 indexed tokenId, address indexed from, address indexed to, uint256 newResaleCount)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function getResaleCount(uint256 tokenId) view returns (uint256)",
  "function getEventId(uint256 tokenId) view returns (uint256)",
  "function getMaxResales(uint256 tokenId) view returns (uint256)"
];

const MARKETPLACE_ABI = [
  "event TicketListed(uint256 indexed tokenId, address indexed seller, uint256 price, uint256 maxPrice)",
  "event TicketSold(uint256 indexed tokenId, address indexed seller, address indexed buyer, uint256 price, uint256 royaltyAmount, uint256 marketplaceFee)",
  "event ListingCancelled(uint256 indexed tokenId, address indexed seller)"
];

class BlockchainListener {
  constructor() {
    this.provider = null;
    this.nftContract = null;
    this.marketplaceContract = null;
    this.isListening = false;
    this.isInitialized = false;
  }

  async initialize() {
    if (this.isInitialized) {
      console.log('⚠️ Blockchain listener already initialized.');
      return true;
    }

    this.isInitialized = true;

    try {
      console.log('🔗 Initializing blockchain listener...');
      this.provider = provider;
      await this.provider.getBlockNumber();
      console.log('✅ Connected to blockchain');

      this.nftContract = new ethers.Contract(
        process.env.BLOCKPASS_NFT_ADDRESS,
        NFT_ABI,
        this.provider
      );

      this.marketplaceContract = new ethers.Contract(
        process.env.MARKETPLACE_ADDRESS,
        MARKETPLACE_ABI,
        this.provider
      );

      console.log(`✅ Contracts initialized:
        NFT: ${process.env.BLOCKPASS_NFT_ADDRESS}
        Marketplace: ${process.env.MARKETPLACE_ADDRESS}`);

      await this.catchUpPastEvents();
      await this.startListening();
      await this.cleanupOldEvents(30);

      return true;
    } catch (error) {
      console.error('❌ Failed to initialize blockchain listener:', error);
      this.isInitialized = false;
      return false;
    }
  }

  async catchUpPastEvents() {
    try {
      console.log('⏪ Catching up on past events...');
      const currentBlock = await this.provider.getBlockNumber();
      const savedBlock = await SystemState.getValue(CURSOR_KEY);
      const fromBlock = savedBlock ? Number(savedBlock) + 1 : Math.max(0, currentBlock - 5000);

      if (savedBlock) {
        console.log(`📌 Resuming from saved block cursor: ${fromBlock}`);
      } else {
        console.log(`📌 No cursor found — scanning last 5000 blocks (from ${fromBlock})`);
      }

      if (fromBlock > currentBlock) {
        console.log('✅ Already up to date, no catch-up needed');
        return;
      }

      let totalProcessed = 0;

      for (let batchStart = fromBlock; batchStart <= currentBlock; batchStart += BATCH_SIZE) {
        const batchEnd = Math.min(batchStart + BATCH_SIZE - 1, currentBlock);
        console.log(`📦 Processing blocks ${batchStart} → ${batchEnd}`);

        const [mintedEvents, listedEvents, soldEvents, transferredEvents] = await Promise.all([
          this.nftContract.queryFilter('TicketMinted', batchStart, batchEnd),
          this.marketplaceContract.queryFilter('TicketListed', batchStart, batchEnd),
          this.marketplaceContract.queryFilter('TicketSold', batchStart, batchEnd),
          this.nftContract.queryFilter('TicketTransferred', batchStart, batchEnd),
        ]);

        for (const event of mintedEvents) {
          await this.handleTicketMinted(event);
        }

        for (const event of listedEvents) {
          await this.handleTicketListed(event);
        }

        for (const event of soldEvents) {
          await this.handleTicketSold(event);
        }

        for (const event of transferredEvents) {
          await this.handleTicketTransferred(event);
        }

        const batchCount = mintedEvents.length + listedEvents.length +
                           soldEvents.length + transferredEvents.length;
        totalProcessed += batchCount;

        await SystemState.setValue(CURSOR_KEY, batchEnd);

        if (batchCount > 0) {
          console.log(`  ✅ Batch done: ${batchCount} events processed`);
        }
      }

      console.log(`✅ Caught up on ${totalProcessed} past events (up to block ${currentBlock})`);
    } catch (error) {
      console.error('❌ Error catching up on past events:', error);
    }
  }

async startListening() {
  if (this.isListening) {
    console.log('⚠️ Listeners already active, skipping');
    return;
  }

  try {
    console.log('👂 Starting blockchain event listeners...');

    const listenerStartBlock = await this.provider.getBlockNumber();
    console.log('📍 Listener starting from block:', listenerStartBlock);

    // ✅ Track latest processed block (cursor persistence)
    this.provider.on('block', async (blockNumber) => {
      try {
        if (blockNumber % 10 === 0) {
          await SystemState.setValue(CURSOR_KEY, blockNumber);
          console.log('📌 Cursor saved at block:', blockNumber);
        }
      } catch (err) {
        console.error('⚠️ Cursor update error:', err.message);
      }
    });

    // ✅ Provider-level error handling (VERY IMPORTANT)
    this.provider.on('error', (error) => {
      console.error('⚠️ Provider error:', error.message);
    });

    // =========================
    // 🎫 TicketMinted
    // =========================
    this.nftContract.on('TicketMinted', async (...args) => {
      try {
        const event = args[args.length - 1]; // last arg = event object
        if (!event || event.blockNumber <= listenerStartBlock) return;

        console.log('🎟️ TicketMinted detected:', {
          tokenId: args[0]?.toString(),
          eventId: args[1]?.toString(),
          to: args[2],
          block: event.blockNumber,
        });

        await this.handleTicketMinted(event);
      } catch (err) {
        console.error('❌ TicketMinted listener error:', err.message);
      }
    });

    // =========================
    // 🏷️ TicketListed
    // =========================
    this.marketplaceContract.on('TicketListed', async (...args) => {
      try {
        const event = args[args.length - 1];
        if (!event || event.blockNumber <= listenerStartBlock) return;

        console.log('📢 TicketListed:', {
          tokenId: args[0]?.toString(),
          seller: args[1],
          price: args[2]?.toString(),
        });

        await this.handleTicketListed(event);
      } catch (err) {
        console.error('❌ TicketListed listener error:', err.message);
      }
    });

    // =========================
    // 💰 TicketSold
    // =========================
    this.marketplaceContract.on('TicketSold', async (...args) => {
      try {
        const event = args[args.length - 1];
        if (!event || event.blockNumber <= listenerStartBlock) return;

        console.log('💸 TicketSold:', {
          tokenId: args[0]?.toString(),
          buyer: args[2],
          price: args[3]?.toString(),
        });

        await this.handleTicketSold(event);
      } catch (err) {
        console.error('❌ TicketSold listener error:', err.message);
      }
    });

    // =========================
    // 🔁 TicketTransferred
    // =========================
    this.nftContract.on('TicketTransferred', async (...args) => {
      try {
        const event = args[args.length - 1];
        if (!event || event.blockNumber <= listenerStartBlock) return;

        console.log('🔄 TicketTransferred:', {
          tokenId: args[0]?.toString(),
          from: args[1],
          to: args[2],
        });

        await this.handleTicketTransferred(event);
      } catch (err) {
        console.error('❌ TicketTransferred listener error:', err.message);
      }
    });

    // =========================
    // ❌ ListingCancelled
    // =========================
    this.marketplaceContract.on('ListingCancelled', async (...args) => {
      try {
        const event = args[args.length - 1];
        if (!event || event.blockNumber <= listenerStartBlock) return;

        console.log('🚫 ListingCancelled:', {
          tokenId: args[0]?.toString(),
          seller: args[1],
        });

        await this.handleListingCancelled(args[0], args[1]);
      } catch (err) {
        console.error('❌ ListingCancelled listener error:', err.message);
      }
    });

    this.isListening = true;
    console.log('✅ Blockchain listener started successfully');

  } catch (error) {
    console.error('❌ Error starting blockchain listener:', error);
  }
}

  // ==================== EVENT HANDLERS ====================

  async handleTicketMinted(event) {
    try {
      const { tokenId, eventId, to, maxResales, maxResalePrice } = event.args;
      const tokenIdNum = Number(tokenId);
      const eventIdNum = Number(eventId);

      const existing = await Ticket.findOne({ tokenId: tokenIdNum });
      if (existing) {
        console.log(`⚠️ Ticket ${tokenIdNum} already exists, updating owner...`);
        existing.owner = to.toLowerCase();
        existing.$isBlockchainUpdate = true;
        await existing.save();
        return;
      }
      const ticket = new Ticket({
        tokenId: tokenIdNum,
        eventId: eventIdNum,
        owner: to.toLowerCase(),
        qrSecret: crypto.randomBytes(32).toString('hex'),
        maxResales: Number(maxResales),
        maxResalePrice: maxResalePrice.toString(),
        isUsed: false,
        resaleCount: 0,
        createdBlockNumber: event.blockNumber || 0  // Add fallback
      });
      // const ticket = new Ticket({
      //   tokenId: tokenIdNum,
      //   eventId: eventIdNum,
      //   owner: to.toLowerCase(),
      //   qrSecret: crypto.randomBytes(32).toString('hex'),
      //   maxResales: Number(maxResales),
      //   maxResalePrice: maxResalePrice.toString(),
      //   isUsed: false,
      //   resaleCount: 0,
      //   createdBlockNumber: event.blockNumber
      // });

      await ticket.save();
      console.log(`✅ Indexed ticket ${tokenIdNum} for event ${eventIdNum}`);
    } catch (error) {
      console.error('❌ Error in handleTicketMinted:', error);
    }
  }

  async handleTicketListed(event) {
    try {
      const { tokenId, seller, price, maxPrice } = event.args;
      const tokenIdNum = Number(tokenId);
      const priceFormatted = ethers.formatEther(price);
      const maxPriceFormatted = ethers.formatEther(maxPrice);

      console.log(`🏷️ TicketListed: tokenId=${tokenIdNum}, seller=${seller}, price=${priceFormatted} ETH`);

      // Deactivate any existing active listing for this token
      await Listing.updateMany(
        { tokenId: tokenIdNum, active: true },
        { active: false, cancelledAt: new Date() }
      );

      // Create new listing
      const listing = new Listing({
        tokenId: tokenIdNum,
        seller: seller.toLowerCase(),
        price: priceFormatted,
        maxPrice: maxPriceFormatted,
        active: true,
        listedAt: new Date(),
        blockchainTxHash: event.transactionHash
      });

      await listing.save();
      console.log(`✅ Indexed listing for ticket ${tokenIdNum} at ${priceFormatted} ETH`);
    } catch (error) {
      console.error('❌ Error in handleTicketListed:', error);
    }
  }

  async handleTicketSold(event) {
    try {
      const { tokenId, buyer } = event.args;
      const tokenIdNum = Number(tokenId);

      console.log(`💰 TicketSold: tokenId=${tokenIdNum}, buyer=${buyer}`);

      // Update ticket owner
      const ticket = await Ticket.findOne({ tokenId: tokenIdNum });
      if (ticket) {
        ticket.owner = buyer.toLowerCase();
        ticket.resaleCount = (ticket.resaleCount || 0) + 1;
        ticket.lastUpdated = new Date();
        ticket.$isBlockchainUpdate = true;
        await ticket.save();
      }

      // Deactivate listing
      await Listing.updateMany(
        { tokenId: tokenIdNum, active: true },
        {
          active: false,
          buyer: buyer.toLowerCase(),
          soldAt: new Date(),
          blockchainTxHash: event.transactionHash
        }
      );

      console.log(`✅ Processed sale for ticket ${tokenIdNum} → new owner: ${buyer.slice(0, 10)}...`);
    } catch (error) {
      console.error('❌ Error in handleTicketSold:', error);
    }
  }

  async handleTicketTransferred(event) {
    try {
      const { tokenId, to } = event.args;
      const tokenIdNum = Number(tokenId);

      // Skip marketplace transfers (handled by TicketSold)
      if (event.transactionHash) {
        const tx = await this.provider.getTransaction(event.transactionHash).catch(() => null);
        if (tx?.to?.toLowerCase() === process.env.MARKETPLACE_ADDRESS?.toLowerCase()) {
          return;
        }
      }

      const ticket = await Ticket.findOne({ tokenId: tokenIdNum });
      if (ticket) {
        ticket.owner = to.toLowerCase();
        ticket.lastUpdated = new Date();
        ticket.$isBlockchainUpdate = true;
        await ticket.save();
        console.log(`🔄 Updated ticket ${tokenIdNum} owner to ${to.slice(0, 10)}...`);
      }
    } catch (error) {
      console.error('❌ Error in handleTicketTransferred:', error);
    }
  }

  async handleListingCancelled(tokenId, seller) {
    try {
      const tokenIdNum = Number(tokenId);
      await Listing.updateMany(
        { tokenId: tokenIdNum, active: true },
        { active: false, cancelledAt: new Date() }
      );
      console.log(`❌ Cancelled listing for ticket ${tokenIdNum}`);
    } catch (error) {
      console.error('❌ Error in handleListingCancelled:', error);
    }
  }

  async cleanupOldEvents(days = 30) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    await ProcessedEvent.deleteMany({ timestamp: { $lt: cutoff } });
    console.log(`🧹 Cleaned up processed events older than ${days} days`);
  }

  stopListening() {
    if (this.isListening) {
      this.provider?.removeAllListeners();
      this.nftContract?.removeAllListeners();
      this.marketplaceContract?.removeAllListeners();
      this.isListening = false;
      this.isInitialized = false;
      console.log('🛑 Blockchain listener stopped');
    }
  }
}

const blockchainListener = new BlockchainListener();
export default blockchainListener;