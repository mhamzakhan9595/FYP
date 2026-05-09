import { ethers } from 'ethers';
import dotenv from 'dotenv';
import crypto from 'crypto';
import Event from '../models/Event.js';
import Ticket from '../models/Ticket.js';
import Listing from '../models/Listing.js';
import ProcessedEvent from '../models/ProcessedEvent.js';
import SystemState from '../models/SystemState.js';
import blockchainService, { provider } from './blockchainService.js';
import { notifyWallet, notifyMany } from './notificationDispatch.js';
import { tryAutoDelistAfterEventCancel } from './eventDelistingService.js';
import { syncTicketsForCancelledEvent } from './refundService.js';
dotenv.config();

const BATCH_SIZE = 1000;
const CURSOR_KEY = 'lastProcessedBlock';

// Full ABIs for proper event parsing
const NFT_ABI = [
  "event TicketMinted(uint256 indexed tokenId, uint256 indexed eventId, address indexed to, uint256 maxResales, uint256 maxResalePrice)",
  "event TicketTransferred(uint256 indexed tokenId, address indexed from, address indexed to, uint256 newResaleCount)",
  "event EventCancelled(uint256 indexed eventId, address indexed cancelledBy)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function getResaleCount(uint256 tokenId) view returns (uint256)",
  "function getEventId(uint256 tokenId) view returns (uint256)",
  "function getMaxResales(uint256 tokenId) view returns (uint256)"
];

const MARKETPLACE_ABI = [
  "event TicketListed(uint256 indexed tokenId, address indexed seller, uint256 price, uint256 maxPrice)",
  "event TicketSold(uint256 indexed tokenId, address indexed seller, address indexed buyer, uint256 price, uint256 royaltyAmount, uint256 marketplaceFee)",
  "event ListingCancelled(uint256 indexed tokenId, address indexed seller)",
  "event EventListingCleanup(uint256 indexed eventId, address indexed initiatedBy, uint256 processedInTx)",
  "event ListingPriceUpdated(uint256 indexed tokenId, address indexed seller, uint256 newPrice, uint256 maxPriceCap)"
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
const fromBlock = savedBlock ? Number(savedBlock) : Math.max(0, currentBlock - 5000);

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

        const [mintedEvents, listedEvents, soldEvents, transferredEvents, eventCancelledEvents, listingCancelledEvents, listingPriceUpdatedEvents] = await Promise.all([
          this.nftContract.queryFilter('TicketMinted', batchStart, batchEnd),
          this.marketplaceContract.queryFilter('TicketListed', batchStart, batchEnd),
          this.marketplaceContract.queryFilter('TicketSold', batchStart, batchEnd),
          this.nftContract.queryFilter('TicketTransferred', batchStart, batchEnd),
          this.nftContract.queryFilter('EventCancelled', batchStart, batchEnd),
          this.marketplaceContract.queryFilter('ListingCancelled', batchStart, batchEnd),
          this.marketplaceContract.queryFilter('ListingPriceUpdated', batchStart, batchEnd),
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

        for (const event of eventCancelledEvents) {
          await this.handleEventCancelled(event);
        }

        for (const event of listingCancelledEvents) {
          const { tokenId, seller } = event.args;
          await this.handleListingCancelled(tokenId, seller);
        }

        for (const event of listingPriceUpdatedEvents) {
          await this.handleListingPriceUpdated(event);
        }

        const batchCount = mintedEvents.length + listedEvents.length +
                           soldEvents.length + transferredEvents.length +
                           eventCancelledEvents.length + listingCancelledEvents.length +
                           listingPriceUpdatedEvents.length;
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
        console.log('👂 Starting blockchain event listeners (polling mode)...');

        const savedBlock = await SystemState.getValue(CURSOR_KEY);
        let lastPolledBlock = savedBlock ? Number(savedBlock) : await this.provider.getBlockNumber();
        console.log('📍 Polling baseline: events AFTER block', lastPolledBlock);

        // Track latest processed block
        this.provider.on('block', async (blockNumber) => {
            try {
                await SystemState.setValue(CURSOR_KEY, blockNumber);
            } catch (err) {
                console.error('⚠️ Cursor update error:', err.message);
            }
        });

        this.provider.on('error', (error) => {
            console.error('⚠️ Provider error:', error.message);
        });

        // =========================
        // POLLING LOOP — runs every 5 seconds
        // =========================
        const pollInterval = 5000; // 5 seconds

        const poll = async () => {
            try {
                const currentBlock = await this.provider.getBlockNumber();
                
                if (currentBlock > lastPolledBlock) {
                    const fromBlock = lastPolledBlock + 1;
                    const toBlock = currentBlock;
                    
                    console.log(`🔍 Polling blocks ${fromBlock} → ${toBlock}`);

                    // Query all event types
                    const [mintedEvents, listedEvents, soldEvents, transferredEvents, listingCancelledEvents, eventCancelledEvents, listingPriceUpdatedEvents] = await Promise.all([
                        this.nftContract.queryFilter('TicketMinted', fromBlock, toBlock).catch(() => []),
                        this.marketplaceContract.queryFilter('TicketListed', fromBlock, toBlock).catch(() => []),
                        this.marketplaceContract.queryFilter('TicketSold', fromBlock, toBlock).catch(() => []),
                        this.nftContract.queryFilter('TicketTransferred', fromBlock, toBlock).catch(() => []),
                        this.marketplaceContract.queryFilter('ListingCancelled', fromBlock, toBlock).catch(() => []),
                        this.nftContract.queryFilter('EventCancelled', fromBlock, toBlock).catch(() => []),
                        this.marketplaceContract.queryFilter('ListingPriceUpdated', fromBlock, toBlock).catch(() => []),
                    ]);

                    let processed = 0;

                    for (const event of mintedEvents) {
                        await this.handleTicketMinted(event);
                        processed++;
                    }
                    for (const event of listedEvents) {
                        await this.handleTicketListed(event);
                        processed++;
                    }
                    for (const event of soldEvents) {
                        await this.handleTicketSold(event);
                        processed++;
                    }
                    for (const event of transferredEvents) {
                        await this.handleTicketTransferred(event);
                        processed++;
                    }
                    for (const event of listingCancelledEvents) {
                        await this.handleListingCancelled(event.args[0], event.args[1]);
                        processed++;
                    }
                    for (const event of eventCancelledEvents) {
                        await this.handleEventCancelled(event);
                        processed++;
                    }
                    for (const event of listingPriceUpdatedEvents) {
                        await this.handleListingPriceUpdated(event);
                        processed++;
                    }

                    if (processed > 0) {
                        console.log(`  ✅ Polled ${processed} events from blocks ${fromBlock}→${toBlock}`);
                    }

                    lastPolledBlock = currentBlock;
                    await SystemState.setValue(CURSOR_KEY, currentBlock);
                }
            } catch (err) {
                console.error('❌ Polling error:', err.message);
            }
            
            // Schedule next poll
            setTimeout(poll, pollInterval);
        };

        // Start first poll after a short delay
        setTimeout(poll, 2000);

        this.isListening = true;
        console.log('✅ Blockchain listener started successfully (polling every 5s)');

    } catch (error) {
        console.error('❌ Error starting blockchain listener:', error);
    }
}

  // ==================== EVENT HANDLERS ====================

 async handleTicketMinted(event) {
    try {
        // Handle both named args and positional args
        const args = event.args;
        const tokenId = args.tokenId || args[0];
        const eventId = args.eventId || args[1];
        const to = args.to || args[2];
        const maxResales = args.maxResales || args[3];
        const maxResalePrice = args.maxResalePrice || args[4];
        
        const tokenIdNum = Number(tokenId);
        const eventIdNum = Number(eventId);

        console.log(`📝 Processing TicketMinted: token=${tokenIdNum}, event=${eventIdNum}, to=${to?.slice(0,10)}...`);

        const existing = await Ticket.findOne({ tokenId: tokenIdNum });
        if (existing) {
            console.log(`⚠️ Ticket ${tokenIdNum} already exists in DB, updating owner...`);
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
            maxResalePrice: maxResalePrice ? maxResalePrice.toString() : '0',
            isUsed: false,
            resaleCount: 0,
            createdBlockNumber: event.blockNumber || 0,
            ticketState: 'active',
            refundState: 'none',
        });

        await ticket.save();
        console.log(`✅ Indexed ticket ${tokenIdNum} for event ${eventIdNum}`);
    } catch (error) {
        console.error('❌ Error in handleTicketMinted:', error.message);
        console.error('   Full error:', error);
    }
}

  async handleListingPriceUpdated(event) {
    try {
      const { tokenId, seller, newPrice, maxPriceCap } = event.args;
      const tokenIdNum = Number(tokenId);
      const priceFormatted = ethers.formatEther(newPrice);
      const maxPriceFormatted = ethers.formatEther(maxPriceCap);
      const sellerLc = String(seller).toLowerCase();

      await Listing.findOneAndUpdate(
        { tokenId: tokenIdNum, active: true, seller: sellerLc },
        {
          price: priceFormatted,
          maxPrice: maxPriceFormatted,
          blockchainTxHash: event.transactionHash,
        }
      );
      console.log(`💲 ListingPriceUpdated: token ${tokenIdNum} → ${priceFormatted} ETH`);
    } catch (error) {
      console.error('❌ Error in handleListingPriceUpdated:', error);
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
      const { tokenId, buyer, seller, price } = event.args;
      const tokenIdNum = Number(tokenId);
      const sellerLc = String(seller).toLowerCase();
      const buyerLc = String(buyer).toLowerCase();

      console.log(`💰 TicketSold: tokenId=${tokenIdNum}, buyer=${buyer}`);

      let chainResale = null;
      try {
        chainResale = await blockchainService.getResaleCount(tokenIdNum);
      } catch { /* ignore */ }

      // Update ticket owner
      const ticket = await Ticket.findOne({ tokenId: tokenIdNum });
      if (ticket) {
        ticket.owner = buyerLc;
        ticket.resaleCount = chainResale != null ? chainResale : (ticket.resaleCount || 0) + 1;
        ticket.lastUpdated = new Date();
        ticket.$isBlockchainUpdate = true;
        await ticket.save();
      }

      // Deactivate listing
      await Listing.updateMany(
        { tokenId: tokenIdNum, active: true },
        {
          active: false,
          buyer: buyerLc,
          soldAt: new Date(),
          blockchainTxHash: event.transactionHash
        }
      );

      const priceEth = price != null ? ethers.formatEther(price) : '';
      await notifyWallet(buyerLc, {
        type: 'ticket_purchased',
        title: 'Purchase confirmed',
        body: `You bought ticket #${tokenIdNum}${priceEth ? ` for ${priceEth} ETH` : ''}.`,
        metadata: { tokenId: tokenIdNum, txHash: event.transactionHash },
      });
      await notifyWallet(sellerLc, {
        type: 'listing_sold',
        title: 'Your listing sold',
        body: `Ticket #${tokenIdNum} sold. Withdraw your proceeds from the marketplace when ready.`,
        metadata: { tokenId: tokenIdNum, txHash: event.transactionHash },
      });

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
        let chainResale = null;
        try {
          chainResale = await blockchainService.getResaleCount(tokenIdNum);
        } catch { /* ignore */ }
        ticket.owner = to.toLowerCase();
        if (chainResale != null) ticket.resaleCount = chainResale;
        ticket.lastUpdated = new Date();
        ticket.$isBlockchainUpdate = true;
        await ticket.save();
        console.log(`🔄 Updated ticket ${tokenIdNum} owner to ${to.slice(0, 10)}...`);
      }
    } catch (error) {
      console.error('❌ Error in handleTicketTransferred:', error);
    }
  }

  async handleEventCancelled(event) {
    try {
      const eventId = Number(event.args?.eventId ?? event.args[0]);
      const cancelledBy = String((event.args?.cancelledBy ?? event.args?.[1]) ?? '').toLowerCase();

      await Event.findOneAndUpdate(
        { eventId },
        {
          chainActive: false,
          chainLifecycle: 'cancelled',
          chainCancelledBy: cancelledBy,
          chainLastSyncedAt: new Date(),
        }
      );

      try {
        await syncTicketsForCancelledEvent(eventId);
      } catch (e) {
        console.error('❌ Refund sync after cancel:', e.message);
      }

      const tickets = await Ticket.find({ eventId }).lean();
      const wallets = new Set();
      if (cancelledBy) wallets.add(cancelledBy);
      for (const t of tickets) wallets.add(t.owner);

      let delistNote = '';
      try {
        const delistResult = await tryAutoDelistAfterEventCancel(eventId);
        if (delistResult.success && delistResult.batches > 0) {
          delistNote = ` Automatic marketplace cleanup ran (${delistResult.batches} batch tx). Escrowed listings for this event were returned to sellers.`;
          console.log(`🧹 Auto delist event ${eventId}:`, delistResult.transactionHashes);
        } else if (delistResult.skipped && delistResult.reason === 'no_relayer_key') {
          delistNote =
            ' If tickets were listed, use “Return escrowed tickets” on the event page (organizer/admin) or cancel each listing from your wallet.';
        } else if (delistResult.skipped && delistResult.reason === 'event_still_active_on_chain') {
          console.warn(`⚠️ Auto delist skipped for ${eventId}: chain still shows event active`);
        }
      } catch (e) {
        console.error('❌ Auto event delist failed:', e.message);
        delistNote =
          ' Marketplace auto-cleanup encountered an error; organizers should use “Return escrowed tickets” or sellers cancel listings manually.';
      }

      await notifyMany([...wallets], {
        type: 'event_cancelled',
        title: `Event #${eventId} cancelled on-chain`,
        body: `This event was cancelled. Tickets are unusable for entry.${delistNote} Open Refunds in the app to request a refund if eligible — payouts are processed manually by the organizer.`,
        metadata: { eventId, txHash: event.transactionHash },
      });

      console.log(`🚫 EventCancelled indexed: eventId=${eventId}`);
    } catch (error) {
      console.error('❌ Error in handleEventCancelled:', error);
    }
  }

  async handleListingCancelled(tokenId, seller) {
    try {
      const tokenIdNum = Number(tokenId);
      await Listing.updateMany(
        { tokenId: tokenIdNum, active: true },
        { active: false, cancelledAt: new Date() }
      );
      const s = String(seller || '').toLowerCase();
      if (s) {
        await notifyWallet(s, {
          type: 'listing_cancelled',
          title: 'Listing removed',
          body: `Your listing for ticket #${tokenIdNum} was cancelled on-chain.`,
          metadata: { tokenId: tokenIdNum },
        });
      }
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