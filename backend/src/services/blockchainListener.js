




import { ethers } from 'ethers';
import dotenv from 'dotenv';
import crypto from 'crypto';

import Event from '../models/Event.js';
import Ticket from '../models/Ticket.js';
import Listing from '../models/Listing.js';
import ProcessedEvent from '../models/ProcessedEvent.js';
import SystemState from '../models/SystemState.js';          // NEW
import blockchainService, { provider } from './blockchainService.js';

dotenv.config();

// ─────────────────────────────────────────────────────────────────────────────
// CHANGES FROM ORIGINAL:
//
// 1. Persistent block cursor (MOST IMPORTANT CHANGE)
//    Before: catchUpPastEvents() always scanned last 5000 blocks.
//            If backend was down > 5000 blocks: events permanently missed.
//            Every restart re-processed the same blocks: wasteful + noisy.
//    After:  Last processed block is saved to MongoDB (SystemState model).
//            On restart, indexer resumes from savedBlock + 1.
//            No events missed, no unnecessary reprocessing.
//
// 2. Fixed startup order: catch up FIRST, then start live listeners
//    Before: startListening() ran before catchUpPastEvents().
//            A new event arriving during catch-up would be processed twice —
//            once by the live listener, once by catch-up.
//            This caused the "Same active listing already exists" warnings.
//    After:  catchUpPastEvents() completes fully, then startListening() begins.
//            No overlap, no duplicates from the startup window.
//
// 3. Fixed handleTicketMinted() signature — now accepts blockNumber
//    Before: catch-up passed blockNumber as 6th arg but function only had 5
//            params. Block number was silently dropped, createdBlockNumber
//            was set to current block (wrong) instead of mint block (correct).
//    After:  blockNumber is a proper parameter, used for createdBlockNumber.
//
// 4. Fixed createTicketFromBlockchain() duplicate owner field
//    Before: owner field appeared twice (copy-paste bug).
//    After:  Single owner field. Clean.
//
// 5. Block cursor is saved after each batch during catch-up
//    WHY: If catch-up crashes halfway through, next restart resumes from
//    the last saved checkpoint rather than starting over.
// ─────────────────────────────────────────────────────────────────────────────

// How many blocks to process in one batch during catch-up.
// Keep this low for local Hardhat (fast). Raise to 2000 for testnets.
const BATCH_SIZE = 1000;

// Key used to store the last processed block in SystemState
const CURSOR_KEY = 'lastProcessedBlock';

const BLOCKPASS_NFT_ABI = [
  "event TicketMinted(uint256 indexed tokenId, uint256 indexed eventId, address indexed to, uint256 maxResales, uint256 maxResalePrice)",
  "event TicketTransferred(uint256 indexed tokenId, address indexed from, address indexed to, uint256 newResaleCount)",
  "event MaxResalePriceSet(uint256 indexed tokenId, uint256 maxPrice, address indexed setBy)",
  "function ownerOf(uint256 tokenId) external view returns (address)"
];

const MARKETPLACE_ABI = [
  "event TicketListed(uint256 indexed tokenId, address indexed seller, uint256 price, uint256 maxPrice)",
  "event TicketSold(uint256 indexed tokenId, address indexed seller, address indexed buyer, uint256 price, uint256 royaltyAmount, uint256 marketplaceFee)",
  "event ListingCancelled(uint256 indexed tokenId, address indexed seller)"
];

class BlockchainListener {
  constructor() {
    this.provider              = null;
    this.nftContract           = null;
    this.marketplaceContract   = null;
    this.isListening           = false;
    this.isInitialized         = false;
    this.reconnectAttempts     = 0;
    this.maxReconnectAttempts  = 5;
  }

  // ── initialize() ────────────────────────────────────────────────────────────
  async initialize() {
    if (this.isInitialized) {
      console.log('⚠️ Blockchain listener already initialized. Skipping.');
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
        BLOCKPASS_NFT_ABI,
        this.provider
      );

      this.marketplaceContract = new ethers.Contract(
        process.env.MARKETPLACE_ADDRESS,
        MARKETPLACE_ABI,
        this.provider
      );

      console.log(`✅ Contracts initialized:
        NFT: ${process.env.BLOCKPASS_NFT_ADDRESS}
        Marketplace: ${process.env.MARKETPLACE_ADDRESS}
      `);

      // CHANGE: Catch up FIRST, then start live listeners.
      // This prevents duplicate processing of events that arrive
      // during the catch-up window.
      await this.catchUpPastEvents();
      await this.startListening();
      await this.cleanupOldEvents(30);

      return true;

    } catch (error) {
      console.error('❌ Failed to initialize blockchain listener:', error);
      this.isInitialized = false;
      this.reconnectAttempts++;

      if (this.reconnectAttempts < this.maxReconnectAttempts) {
        console.log(`🔄 Retrying in 5 seconds... (${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
        setTimeout(() => this.initialize(), 5000);
      }

      return false;
    }
  }

  // ── catchUpPastEvents() ──────────────────────────────────────────────────────
  /**
   * Process all blockchain events from the last saved block cursor to now.
   *
   * CHANGE: Uses a persistent block cursor stored in MongoDB (SystemState).
   * If no cursor exists (first run), falls back to scanning last 5000 blocks.
   * After processing each batch, saves the cursor so restarts resume correctly.
   */
  async catchUpPastEvents() {
    try {
      console.log('⏪ Catching up on past events...');

      const currentBlock = await this.provider.getBlockNumber();

      // Read the saved cursor — where we left off last time
      const savedBlock   = await SystemState.getValue(CURSOR_KEY);

      // If we have a saved cursor, start from there.
      // If this is the first run, fall back to last 5000 blocks.
      const fromBlock = savedBlock
        ? Number(savedBlock) + 1
        : Math.max(0, currentBlock - 5000);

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

      // Process in batches to avoid RPC timeout on large ranges
      for (let batchStart = fromBlock; batchStart <= currentBlock; batchStart += BATCH_SIZE) {
        const batchEnd = Math.min(batchStart + BATCH_SIZE - 1, currentBlock);

        console.log(`📦 Processing blocks ${batchStart} → ${batchEnd}`);

        // Fetch all event types for this block range in parallel
        const [mintedEvents, listedEvents, soldEvents, transferredEvents] = await Promise.all([
          this.nftContract.queryFilter('TicketMinted',      batchStart, batchEnd),
          this.marketplaceContract.queryFilter('TicketListed',         batchStart, batchEnd),
          this.marketplaceContract.queryFilter('TicketSold',           batchStart, batchEnd),
          this.nftContract.queryFilter('TicketTransferred', batchStart, batchEnd),
        ]);

        // Process in order: mint → list → sell → transfer
        for (const event of mintedEvents) {
          await this.handleTicketMinted(
            event.args.tokenId,
            event.args.eventId,
            event.args.to,
            event.args.maxResales,
            event.args.maxResalePrice,
            event.blockNumber  // FIXED: now correctly passed and used
          );
        }

        for (const event of listedEvents) {
          await this.handleTicketListed(
            event.args.tokenId,
            event.args.seller,
            event.args.price,
            event.args.maxPrice
          );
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

        // SAVE CURSOR after each successful batch
        // If the process crashes mid-catch-up, next restart resumes
        // from this checkpoint rather than starting over.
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

  // ── startListening() ────────────────────────────────────────────────────────
  /**
   * Attach live event listeners. Called AFTER catchUpPastEvents() completes.
   * Also updates the block cursor as new blocks arrive.
   */
  async startListening() {
    if (this.isListening) {
      console.log('⚠️ Listeners already active, skipping');
      return;
    }

    try {
      console.log('👂 Starting blockchain event listeners...');

      const listenerStartBlock = await this.provider.getBlockNumber();

      this.provider.on('block', async (blockNumber) => {
        await SystemState.setValue(CURSOR_KEY, blockNumber);
      });

      // Helper: Build a synthetic event object from positional args
      // In ethers v6 + Hardhat live listeners, the last arg is the full EventLog
      const buildEvent = (args) => {
        const event = args[args.length - 1];
        // If the last arg looks like an EventLog, use it
        if (event && typeof event === 'object' && event.transactionHash) {
          return event;
        }
        // Fallback: build minimal event from whatever we have
        return {
          args: args.slice(0, -1),
          transactionHash: null,
          blockNumber: 0,
          logIndex: 0,
        };
      };

      // ── TicketMinted ──────────────────────────────────────────────────
      this.nftContract.on('TicketMinted', async (...args) => {
        try {
          const event = buildEvent(args);
          if (!event.transactionHash) {
            console.log('⚠️ TicketMinted live event skipped (no txHash, likely replay)');
            return;
          }
          // Dedup check for live events
          const eventKey = `${event.transactionHash}-${event.logIndex || event.index}`;
          if (await this.isEventProcessed(eventKey)) return;
          await this.markEventProcessed(eventKey, {
            tokenId: event.args[0]?.toString(),
            txHash: event.transactionHash,
            logIndex: event.logIndex || event.index,
            type: 'TicketMinted',
            timestamp: new Date()
          });

          if (event.blockNumber <= listenerStartBlock) return;

          await this.handleTicketMinted(
            event.args[0],  // tokenId
            event.args[1],  // eventId
            event.args[2],  // to
            event.args[3],  // maxResales
            event.args[4],  // maxResalePrice
            event.blockNumber
          );
        } catch (error) {
          console.error('❌ Error handling TicketMinted (live):', error.message);
        }
      });

      // ── TicketListed ──────────────────────────────────────────────────
      this.marketplaceContract.on('TicketListed', async (...args) => {
        try {
          const event = buildEvent(args);
          if (!event.transactionHash) return;
          const eventKey = `${event.transactionHash}-${event.logIndex || event.index}`;
          if (await this.isEventProcessed(eventKey)) return;
          await this.markEventProcessed(eventKey, {
            tokenId: event.args[0]?.toString(),
            txHash: event.transactionHash,
            logIndex: event.logIndex || event.index,
            type: 'TicketListed',
            timestamp: new Date()
          });

          if (event.blockNumber <= listenerStartBlock) return;

          await this.handleTicketListed(
            event.args[0],  // tokenId
            event.args[1],  // seller
            event.args[2],  // price
            event.args[3],  // maxPrice
            event            // full event object
          );
        } catch (error) {
          console.error('❌ Error handling TicketListed (live):', error.message);
        }
      });

      // ── TicketSold ────────────────────────────────────────────────────
      this.marketplaceContract.on('TicketSold', async (...args) => {
        try {
          const event = buildEvent(args);
          if (!event.transactionHash) return;
          const eventKey = `${event.transactionHash}-${event.logIndex || event.index}`;
          if (await this.isEventProcessed(eventKey)) return;
          await this.markEventProcessed(eventKey, {
            tokenId: event.args[0]?.toString(),
            txHash: event.transactionHash,
            logIndex: event.logIndex || event.index,
            type: 'TicketSold',
            timestamp: new Date()
          });

          if (event.blockNumber <= listenerStartBlock) return;

          await this.handleTicketSold(event);
        } catch (error) {
          console.error('❌ Error handling TicketSold (live):', error.message);
        }
      });

      // ── TicketTransferred ─────────────────────────────────────────────
      this.nftContract.on('TicketTransferred', async (...args) => {
        try {
          const event = buildEvent(args);
          if (!event.transactionHash) return;
          const eventKey = `${event.transactionHash}-${event.logIndex || event.index}`;
          if (await this.isEventProcessed(eventKey)) return;
          await this.markEventProcessed(eventKey, {
            tokenId: event.args[0]?.toString(),
            txHash: event.transactionHash,
            logIndex: event.logIndex || event.index,
            type: 'TicketTransferred',
            timestamp: new Date()
          });

          if (event.blockNumber <= listenerStartBlock) return;

          await this.handleTicketTransferred(event);
        } catch (error) {
          console.error('❌ Error handling TicketTransferred (live):', error.message);
        }
      });

      // ── ListingCancelled ──────────────────────────────────────────────
      this.marketplaceContract.on('ListingCancelled', async (...args) => {
        try {
          const event = buildEvent(args);
          if (!event.transactionHash) return;
          const eventKey = `${event.transactionHash}-${event.logIndex || event.index}`;
          if (await this.isEventProcessed(eventKey)) return;

          if (event.blockNumber <= listenerStartBlock) return;

          await this.handleListingCancelled(
            event.args[0],  // tokenId
            event.args[1]   // seller
          );
        } catch (error) {
          console.error('❌ Error handling ListingCancelled (live):', error.message);
        }
      });

      this.isListening = true;
      console.log('✅ Blockchain listener started (authoritative mode)');

    } catch (error) {
      console.error('❌ Error starting blockchain listener:', error);
    }
  }
//  async startListening()
 
// {
//     if (this.isListening) {
//       console.log('⚠️ Listeners already active, skipping');
//       return;
//     }

//     try {
//       console.log('👂 Starting blockchain event listeners...');

//       // Only process events from blocks AFTER catch-up completed
//       const listenerStartBlock = await this.provider.getBlockNumber();

//       this.provider.on('block', async (blockNumber) => {
//         await SystemState.setValue(CURSOR_KEY, blockNumber);
//       });

//       this.marketplaceContract.on('TicketSold', async (tokenId, seller, buyer, price, royaltyAmount, marketplaceFee, event) => {
//   // event is the last argument in ethers v6
//   if (!event || !event.transactionHash) {
//     console.warn('⚠️ TicketSold event missing transaction data, skipping');
//     return;
//   }
//   if (event.blockNumber <= listenerStartBlock) return;
//   try { await this.handleTicketSold(event); }
//   catch (error) { console.error('❌ Error handling TicketSold:', error); }
// });

//      this.nftContract.on('TicketTransferred', async (tokenId, from, to, newResaleCount, event) => {
//   if (!event || !event.transactionHash) {
//     console.warn('⚠️ TicketTransferred event missing transaction data, skipping');
//     return;
//   }
//   if (event.blockNumber <= listenerStartBlock) return;
//   try { await this.handleTicketTransferred(event); }
//   catch (error) { console.error('❌ Error handling TicketTransferred:', error); }
// });

//       this.nftContract.on('TicketMinted', async (tokenId, eventId, to, maxResales, maxResalePrice, event) => {
//   if (!event || !event.transactionHash) {
//     console.warn('⚠️ TicketMinted event missing transaction data, skipping');
//     return;
//   }
//   if (event.blockNumber <= listenerStartBlock) return;
//   try {
//     await this.handleTicketMinted(
//       tokenId,
//       eventId,
//       to,
//       maxResales,
//       maxResalePrice,
//       event.blockNumber
//     );
//   } catch (error) { console.error('❌ Error handling TicketMinted:', error); }
// });

//     this.marketplaceContract.on('TicketListed', async (tokenId, seller, price, maxPrice, event) => {
//   if (!event || !event.transactionHash) {
//     console.warn('⚠️ TicketListed event missing transaction data, skipping');
//     return;
//   }
//   if (event.blockNumber <= listenerStartBlock) return;
//   try { await this.handleTicketListed(tokenId, seller, price, maxPrice, event); }
//   catch (error) { console.error('❌ Error handling TicketListed:', error); }
// });

//      this.marketplaceContract.on('ListingCancelled', async (tokenId, seller, event) => {
//   if (!event || !event.transactionHash) {
//     console.warn('⚠️ ListingCancelled event missing transaction data, skipping');
//     return;
//   }
//   if (event.blockNumber <= listenerStartBlock) return;
//   try { await this.handleListingCancelled(tokenId, seller); }
//   catch (error) { console.error('❌ Error handling ListingCancelled:', error); }
// });

//       this.isListening = true;
//       console.log('✅ Blockchain listener started (authoritative mode)');

//     } catch (error) {
//       console.error('❌ Error starting blockchain listener:', error);
//     }
//   }
  // ── handleTicketMinted() ─────────────────────────────────────────────────────
  /**
   * CHANGE: Added blockNumber parameter.
   * Before: blockNumber was passed by catchUpPastEvents() but silently dropped.
   *         createdBlockNumber was set to current block instead of mint block.
   * After:  blockNumber is used for createdBlockNumber — accurate historical data.
   */
  async handleTicketMinted(tokenId, eventId, to, maxResales, maxResalePrice, blockNumber) {
    try {
      console.log(`🎫 TicketMinted: tokenId=${tokenId}, eventId=${eventId}, to=${to}`);

      const tokenIdInt = parseInt(tokenId.toString());

      const existingTicket = await Ticket.findOne({ tokenId: tokenIdInt });
      if (existingTicket) {
        console.log(`⚠️ Ticket ${tokenId} already exists, updating owner...`);
        existingTicket.owner               = to.toLowerCase();
        existingTicket.$isBlockchainUpdate = true;
        existingTicket.$isCatchUp          = true;
        await existingTicket.save();
        return;
      }

      const qrSecret = crypto.randomBytes(32).toString('hex');

      // Use provided blockNumber if available, otherwise fetch current
      const mintBlock = blockNumber
        ? Number(blockNumber)
        : await this.provider.getBlockNumber();

      const ticket = new Ticket({
        tokenId:            tokenIdInt,
        eventId:            parseInt(eventId.toString()),
        owner:              to.toLowerCase(),
        qrSecret,
        maxResales:         parseInt(maxResales.toString()),
        maxResalePrice:     maxResalePrice.toString(),
        isUsed:             false,
        resaleCount:        0,
        createdBlockNumber: mintBlock,   // FIXED: correct block number
      });

      ticket.$isCatchUp = true;
      await ticket.save();

      console.log(`✅ Indexed minted ticket ${tokenId} for owner ${to}`);

    } catch (error) {
      console.error(`❌ Error handling TicketMinted for token ${tokenId}:`, error);
    }
  }

  // ── handleTicketTransferred() ────────────────────────────────────────────────
  async handleTicketTransferred(event) {
    try {
      const { tokenId, from, to, newResaleCount } = event.args;
      const txHash   = event.transactionHash;
      const logIndex = event.logIndex;

      const eventKey = `${txHash}-${logIndex}`;
      if (await this.isEventProcessed(eventKey)) {
        console.log(`⚠️ TicketTransferred already processed: ${eventKey}`);
        return;
      }

      if (!txHash) {
        console.log(`⚠️ Skipping TicketTransferred with null txHash`);
        return;
      }

      // Ignore transfers that came from marketplace transactions
      try {
        const tx = await this.provider.getTransaction(txHash);
        if (tx?.to?.toLowerCase() === process.env.MARKETPLACE_ADDRESS.toLowerCase()) {
          console.log(`⚠️ Ignoring marketplace tx transfer: ${txHash}`);
          return;
        }
      } catch (err) {
        console.warn(`⚠️ Could not fetch transaction ${txHash}:`, err.message);
        return;
      }

      console.log(`🔄 TicketTransferred (wallet-to-wallet): tokenId=${tokenId}, to=${to}`);

      const ticket = await Ticket.findOne({ tokenId: parseInt(tokenId.toString()) });
      if (ticket) {
        const resaleCount          = await blockchainService.getResaleCount(tokenId);
        ticket.owner               = to.toLowerCase();
        ticket.resaleCount         = Number(resaleCount);
        ticket.lastUpdated         = new Date();
        ticket.$isBlockchainUpdate = true;
        await ticket.save();
      } else {
        await this.createTicketFromBlockchain(tokenId);
      }

      await this.markEventProcessed(eventKey, {
        tokenId:   tokenId.toString(),
        txHash,
        logIndex,
        type:      'TicketTransferred',
        timestamp: new Date()
      });

      console.log(`✅ Processed wallet-to-wallet transfer for ticket ${tokenId}`);

    } catch (error) {
      console.error('❌ Error handling TicketTransferred:', error);
    }
  }

  // ── handleTicketListed() ────────────────────────────────────────────────────
async handleTicketListed(tokenId, seller, price, maxPrice, ...rest) {
  try {
    // Extract event object — present when called from live listener
    const event = rest.find(a => a && typeof a === 'object' && a.transactionHash);
    
    // Deduplicate using txHash-logIndex if event object is available
    if (event?.transactionHash && event?.logIndex !== undefined) {
      const eventKey = `${event.transactionHash}-${event.logIndex}`;
      if (await this.isEventProcessed(eventKey)) {
        console.log(`⚠️ TicketListed already processed: ${eventKey}`);
        return;
      }
      await this.markEventProcessed(eventKey, {
        tokenId:   tokenId.toString(),
        txHash:    event.transactionHash,
        logIndex:  event.logIndex,
        type:      'TicketListed',
        timestamp: new Date()
      });
    }

    console.log(`🏷️ TicketListed: tokenId=${tokenId}, seller=${seller}, price=${price}`);

    const tokenIdNum        = parseInt(tokenId.toString());
    const sellerLower       = seller.toLowerCase();
    const priceFormatted    = ethers.formatUnits(price, 'ether');
    const maxPriceFormatted = ethers.formatUnits(maxPrice, 'ether');

    const existingActiveListing = await Listing.findOne({
      tokenId: tokenIdNum,
      active:  true
    });

    if (existingActiveListing) {
      if (existingActiveListing.seller === sellerLower &&
          existingActiveListing.price  === priceFormatted) {
        //console.log(`⚠️ Same active listing already exists for token ${tokenId}, skipping`);
        return;
      }
      existingActiveListing.active      = false;
      existingActiveListing.cancelledAt = new Date();
      await existingActiveListing.save();
    }

    await Listing.updateMany(
      { tokenId: tokenIdNum, active: true },
      { active: false, cancelledAt: new Date() }
    );

    const listing = new Listing({
      tokenId:  tokenIdNum,
      seller:   sellerLower,
      price:    priceFormatted,
      maxPrice: maxPriceFormatted,
      active:   true,
      listedAt: new Date()
    });

    await listing.save();
    console.log(`✅ Indexed listing for ticket ${tokenId} at ${priceFormatted} ETH`);

  } catch (error) {
    console.error(`❌ Error handling TicketListed for token ${tokenId}:`, error);
  }
}

  // ── handleTicketSold() ──────────────────────────────────────────────────────
  async handleTicketSold(event) {
    try {
      const { tokenId, seller, buyer, price } = event.args;
      const txHash   = event.transactionHash;
      const logIndex = event.logIndex;

      const eventKey = `${txHash}-${logIndex}`;
      if (await this.isEventProcessed(eventKey)) {
        console.log(`⚠️ TicketSold already processed: ${eventKey}`);
        return;
      }

      console.log(`💰 TicketSold: tokenId=${tokenId}, tx=${txHash}`);

      // Mark processed FIRST — prevents double-processing if handler crashes
      await this.markEventProcessed(eventKey, {
        tokenId:   tokenId.toString(),
        txHash,
        logIndex,
        type:      'TicketSold',
        timestamp: new Date()
      });

      // Brief wait for block finality before reading state
      await new Promise(resolve => setTimeout(resolve, 2000));

      const [currentOwner, currentResaleCount] = await Promise.all([
        blockchainService.getOwner(tokenId),
        blockchainService.getResaleCount(tokenId),
      ]);

      if (currentOwner.toLowerCase() !== buyer.toLowerCase()) {
        console.warn(`⚠️ Ownership mismatch for ${tokenId}. Event buyer: ${buyer}, On-chain: ${currentOwner}`);
      }

      const ticket = await Ticket.findOne({ tokenId: parseInt(tokenId.toString()) });
      if (ticket) {
        ticket.owner               = currentOwner.toLowerCase();
        ticket.resaleCount         = Number(currentResaleCount);
        ticket.lastUpdated         = new Date();
        ticket.$isBlockchainUpdate = true;
        await ticket.save();
      } else {
        await this.createTicketFromBlockchain(tokenId);
      }

      await Listing.updateMany(
        { tokenId: parseInt(tokenId.toString()), active: true },
        {
          active:       false,
          buyer:        buyer.toLowerCase(),
          soldAt:       new Date(),
          authTxHash:   txHash,
          authLogIndex: logIndex,
        }
      );

      console.log(`✅ Sale processed for ticket ${tokenId} — new owner: ${currentOwner}`);

    } catch (error) {
      console.error('❌ Error handling TicketSold:', error);
    }
  }

  // ── handleListingCancelled() ─────────────────────────────────────────────────
  async handleListingCancelled(tokenId, seller) {
    try {
      console.log(`❌ ListingCancelled: tokenId=${tokenId}, seller=${seller}`);

      await Listing.updateMany(
        { tokenId: parseInt(tokenId.toString()), active: true },
        { active: false, cancelledAt: new Date() }
      );

      console.log(`✅ Cancelled listing for ticket ${tokenId}`);

    } catch (error) {
      console.error(`❌ Error handling ListingCancelled for token ${tokenId}:`, error);
    }
  }

  // ── createTicketFromBlockchain() ─────────────────────────────────────────────
  /**
   * CHANGE: Removed duplicate owner field.
   */
  async createTicketFromBlockchain(tokenId) {
    try {
      const nftContract = new ethers.Contract(
        process.env.BLOCKPASS_NFT_ADDRESS,
        [
          "function ownerOf(uint256) view returns (address)",
          "function getResaleCount(uint256) view returns (uint256)",
          "function getEventId(uint256) view returns (uint256)",
          "function getMaxResales(uint256) view returns (uint256)"
        ],
        this.provider
      );

      const [owner, resaleCount, eventId, maxResales] = await Promise.all([
        nftContract.ownerOf(tokenId),
        nftContract.getResaleCount(tokenId),
        nftContract.getEventId(tokenId),
        nftContract.getMaxResales(tokenId)
      ]);

      const ticket = new Ticket({
        tokenId:            parseInt(tokenId.toString()),
        eventId:            Number(eventId),
        owner:              owner.toLowerCase(),   // FIXED: single owner field
        qrSecret:           crypto.randomBytes(32).toString('hex'),
        maxResales:         Number(maxResales),
        maxResalePrice:     '0',
        isUsed:             false,
        resaleCount:        Number(resaleCount),
        createdBlockNumber: await this.provider.getBlockNumber()
      });

      ticket.$isCatchUp = true;
      await ticket.save();
      console.log(`✅ Created missing ticket ${tokenId} from blockchain`);

    } catch (error) {
      console.error(`❌ Failed to create ticket ${tokenId} from blockchain:`, error);
    }
  }

  // ── Deduplication helpers ─────────────────────────────────────────────────────
  async isEventProcessed(eventKey) {
    const processed = await ProcessedEvent.findOne({ eventKey });
    return !!processed;
  }

  async markEventProcessed(eventKey, metadata) {
    await ProcessedEvent.findOneAndUpdate(
      { eventKey },
      metadata,
      { upsert: true }
    );
  }

  async cleanupOldEvents(days = 30) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    await ProcessedEvent.deleteMany({ timestamp: { $lt: cutoff } });
    console.log(`🧹 Cleaned up processed events older than ${days} days`);
  }

  // ── stopListening() ───────────────────────────────────────────────────────────
  stopListening() {
    if (this.isListening) {
      this.provider.removeAllListeners('block');
      this.nftContract.removeAllListeners();
      this.marketplaceContract.removeAllListeners();
      this.isListening   = false;
      this.isInitialized = false;
      console.log('🛑 Blockchain listener stopped');
    }
  }
}

const blockchainListener = new BlockchainListener();
export default blockchainListener;