import Event from '../models/Event.js';
import Counter from '../models/Counter.js';
import User from '../models/User.js';
import Ticket from '../models/Ticket.js';
import Listing from '../models/Listing.js';
import RefundRecord from '../models/RefundRecord.js';
import EventBroadcast from '../models/EventBroadcast.js';
import blockchainService from '../services/blockchainService.js';
import { notifyMany } from '../services/notificationDispatch.js';
import {
  collectEscrowedListingTokenIdsForEvent,
  MARKETPLACE_MAX_CANCEL_BATCH,
} from '../services/eventDelistingService.js';
import { summarizeEventRefunds } from '../services/refundService.js';
import { coverImageUrlError } from '../utils/coverImageUrl.js';

const EVENT_CATEGORY_ENUM = new Set([
    'concert', 'festival', 'sports', 'theater', 'conference', 'comedy', 'gaming',
    'club_night', 'expo', 'university', 'crypto_web3', 'community', 'workshop', 'mixed_experience',
]);

const VISUAL_MOOD_ENUM = new Set([
    '', 'neon', 'cinematic', 'luxury', 'underground', 'retro', 'high_energy', 'elegant',
    'dark', 'futuristic', 'minimal', 'atmospheric',
]);

const formatEvent = (e, extra = {}) => {
    const o = typeof e.toObject === 'function' ? e.toObject() : e;
    return {
        eventId: o.eventId, name: o.name, description: o.description, organizer: o.organizer,
        date: o.date, venue: o.venue, maxTickets: o.maxTickets, ticketPrice: o.ticketPrice,
        maxResalePrice: o.maxResalePrice, royaltyBps: o.royaltyBps, maxResales: o.maxResales,
        category: o.category || 'mixed_experience',
        visualMood: o.visualMood || '',
        coverImageUrl: o.coverImageUrl || '',
        isActive: o.isActive, status: o.status, rejectedReason: o.rejectedReason,
        approvedAt: o.approvedAt, approvedBy: o.approvedBy,
        onChainTxHash: o.onChainTxHash, createdAt: o.createdAt,
        chainActive: o.chainActive !== undefined ? o.chainActive : true,
        chainLifecycle: o.chainLifecycle || 'unknown',
        chainCancelledBy: o.chainCancelledBy || '',
        chainLastSyncedAt: o.chainLastSyncedAt,
        validators: o.validators || [],
        refundPolicy: o.refundPolicy || {
            refundsOpen: true,
            includeUsedTickets: false,
            defaultPartialRefundBps: 10000,
            creditsNote: '',
            replacementEventId: null,
            compensationMessage: '',
        },
        ...extra,
    };
};

function computePublicLifecycle(evDoc, info, nowSec) {
    if (!info || !info.organizer || info.organizer === '0x0000000000000000000000000000000000000000') {
        return {
            key: 'not_on_chain',
            label: 'Not registered on-chain yet',
            chainActive: null,
            ticketsMinted: null,
            endTime: null,
            soldOut: false,
        };
    }
    if (evDoc.chainLifecycle === 'cancelled' || !info.active) {
        return {
            key: 'cancelled',
            label: 'Cancelled on-chain',
            chainActive: false,
            ticketsMinted: info.ticketsMinted,
            endTime: info.endTime,
            soldOut: false,
        };
    }
    const endedByTime = info.endTime > 0 && nowSec >= info.endTime;
    if (endedByTime) {
        return {
            key: 'ended',
            label: 'Event window ended on-chain',
            chainActive: false,
            ticketsMinted: info.ticketsMinted,
            endTime: info.endTime,
            soldOut: false,
        };
    }
    const huge = !Number.isFinite(info.maxTickets) || info.maxTickets <= 0 || info.maxTickets > 1e35;
    const soldOut = !huge && info.ticketsMinted >= info.maxTickets;
    if (soldOut) {
        return {
            key: 'sold_out',
            label: 'Sold out (mint cap reached)',
            chainActive: true,
            ticketsMinted: info.ticketsMinted,
            endTime: info.endTime,
            soldOut: true,
        };
    }
    return {
        key: 'active',
        label: 'Active on-chain',
        chainActive: true,
        ticketsMinted: info.ticketsMinted,
        endTime: info.endTime,
        soldOut: false,
    };
}

async function enrichEventPayload(evDoc) {
    const base = formatEvent(evDoc);
    let chain = null;
    let lifecycle = null;
    let organizerVerified = false;
    try {
        const orgUser = await User.findOne({ wallet: evDoc.organizer?.toLowerCase() }).lean();
        organizerVerified = Boolean(orgUser?.organizerVerified);
    } catch { /* ignore */ }

    try {
        const info = await blockchainService.getEventInfo(evDoc.eventId);
        const nowSec = Math.floor(Date.now() / 1000);
        lifecycle = computePublicLifecycle(evDoc, info, nowSec);
        chain = info && info.organizer && info.organizer !== '0x0000000000000000000000000000000000000000'
            ? {
                organizer: info.organizer,
                maxTickets: info.maxTickets,
                ticketsMinted: info.ticketsMinted,
                endTime: info.endTime,
                active: info.active,
            }
            : null;
    } catch (e) {
        console.warn('enrichEventPayload chain read:', e.message);
    }

    return {
        ...base,
        organizerVerified,
        lifecycle,
        chain,
    };
}

// Counter with collision retry (FIX CR-1 race)
const getNextEventId = async (maxRetries = 5) => {
    for (let i = 0; i < maxRetries; i++) {
        const c = await Counter.findOneAndUpdate(
            { name: 'eventId' },
            { $inc: { seq: 1 } },
            { new: true, upsert: true }
        );
        try {
            const info = await blockchainService.getEventInfo(c.seq);
            if (info && info.organizer && info.organizer !== '0x0000000000000000000000000000000000000000') {
                continue; // Skip: already exists on-chain
            }
        } catch { /* event not registered yet - fine */ }
        return c.seq;
    }
    throw new Error('Could not allocate event ID');
};

export const createEvent = async (req, res) => {
    try {
        const { name, description, date, venue, maxTickets, ticketPrice,
                maxResalePrice = '0', royaltyBps = 500, maxResales = 3,
                category, visualMood = '', coverImageUrl = '' } = req.body;

        if (!name || !description || !date || !venue || !maxTickets || !ticketPrice) {
            return res.status(400).json({ error: 'All fields required' });
        }
        if (!category || typeof category !== 'string' || !EVENT_CATEGORY_ENUM.has(String(category).trim())) {
            return res.status(400).json({ error: 'Valid event category is required' });
        }
        if (Number(maxTickets) <= 0) return res.status(400).json({ error: 'maxTickets > 0' });
        if (parseFloat(ticketPrice) <= 0) return res.status(400).json({ error: 'ticketPrice > 0' });

        const moodKey = visualMood == null ? '' : String(visualMood).trim();
        if (!VISUAL_MOOD_ENUM.has(moodKey)) {
            return res.status(400).json({ error: 'Invalid visual mood' });
        }

        let cover = coverImageUrl == null ? '' : String(coverImageUrl).trim().slice(0, 2000);
        const coverErr = coverImageUrlError(cover);
        if (coverErr) {
            return res.status(400).json({ error: coverErr });
        }

        const eventId = await getNextEventId();

        const ev = await Event.create({
            eventId, name: String(name).slice(0, 200),
            description: String(description).slice(0, 5000),
            organizer: req.wallet, date: new Date(date), venue: String(venue).slice(0, 200),
            maxTickets: Number(maxTickets), ticketPrice: String(ticketPrice),
            maxResalePrice: String(maxResalePrice), royaltyBps: Number(royaltyBps),
            maxResales: Number(maxResales), status: 'pending',
            category: String(category).trim(),
            visualMood: moodKey,
            coverImageUrl: cover,
        });

        res.status(201).json({ success: true, event: formatEvent(ev), message: 'Submitted for admin approval' });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Internal server error' }); }
};

export const getEvents = async (req, res) => {
    try {
        const { organizer, active, status } = req.query;
        const filter = {};
        if (organizer) filter.organizer = organizer.toLowerCase();
        else filter.status = 'approved';
        if (organizer && status) filter.status = status;
        if (active !== undefined) filter.isActive = active === 'true';

        const events = await Event.find(filter).sort({ date: 1 }).limit(500);
        res.json({ success: true, events: events.map((ev) => formatEvent(ev)) });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Internal' }); }
};

export const getEventById = async (req, res) => {
    try {
        const ev = await Event.findOne({ eventId: parseInt(req.params.eventId, 10) });
        if (!ev) return res.status(404).json({ error: 'Not found' });
        if (ev.status !== 'approved' && req.wallet !== ev.organizer && req.role !== 'admin') {
            return res.status(404).json({ error: 'Not found' });
        }
        const payload = await enrichEventPayload(ev);
        if (ev.status === 'pending') {
            payload.lifecycle = {
                key: 'pending_approval',
                label: 'Pending platform approval',
                chainActive: null,
                ticketsMinted: null,
                endTime: null,
                soldOut: false,
            };
        }
        res.json({ success: true, event: payload });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Internal' }); }
};

export const getEventOps = async (req, res) => {
    try {
        const eventId = parseInt(req.params.eventId, 10);
        const ev = await Event.findOne({ eventId });
        if (!ev) return res.status(404).json({ error: 'Not found' });
        const w = req.wallet?.toLowerCase();
        if (req.role !== 'admin' && ev.organizer !== w) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const tokenRows = await Ticket.find({ eventId })
            .select('tokenId isUsed owner refundState ticketState')
            .lean();
        const tokenIds = tokenRows.map((r) => r.tokenId);
        const activeListings = tokenIds.length
            ? await Listing.countDocuments({ tokenId: { $in: tokenIds }, active: true })
            : 0;

        let refundSummary = null;
        try {
            refundSummary = await summarizeEventRefunds(eventId);
        } catch { /* ignore */ }

        res.json({
            success: true,
            ops: {
                eventId,
                ticketsIndexed: tokenRows.length,
                checkIns: tokenRows.filter((t) => t.isUsed).length,
                activeListings,
                uniqueHolders: new Set(tokenRows.map((t) => t.owner)).size,
                refundSummary,
                refundableTickets: tokenRows.filter((t) => t.refundState === 'refundable').length,
            },
        });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Internal' });
    }
};

export const getEventBroadcasts = async (req, res) => {
    try {
        const eventId = parseInt(req.params.eventId, 10);
        const ev = await Event.findOne({ eventId });
        if (!ev) return res.status(404).json({ error: 'Not found' });
        if (ev.status !== 'approved' && req.wallet !== ev.organizer && req.role !== 'admin') {
            return res.status(404).json({ error: 'Not found' });
        }
        const items = await EventBroadcast.find({ eventId })
            .sort({ createdAt: -1 })
            .limit(25)
            .lean();
        res.json({ success: true, broadcasts: items });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Internal' });
    }
};

export const postEventBroadcast = async (req, res) => {
    try {
        const eventId = parseInt(req.params.eventId, 10);
        const body = String(req.body?.body || '').trim();
        if (body.length < 3) return res.status(400).json({ error: 'Message required' });
        if (body.length > 2000) return res.status(400).json({ error: 'Too long' });

        const ev = await Event.findOne({ eventId });
        if (!ev) return res.status(404).json({ error: 'Not found' });
        const w = req.wallet?.toLowerCase();
        if (req.role !== 'admin' && ev.organizer !== w) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const doc = await EventBroadcast.create({
            eventId,
            organizerWallet: req.wallet.toLowerCase(),
            body,
        });

        const owners = await Ticket.distinct('owner', { eventId });
        const wallets = owners.map((o) => o.toLowerCase()).filter(Boolean).slice(0, 250);
        if (wallets.length) {
            await notifyMany(wallets, {
                type: 'organizer_broadcast',
                title: `Update: ${ev.name}`,
                body,
                metadata: { eventId },
            });
        }

        res.status(201).json({ success: true, broadcast: doc });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Internal' });
    }
};
// FIX CR-1: Auto-trigger on-chain createEvent with retry logic and nonce management
// AFTER (Admin only approves in DB, organizer registers on-chain)
export const approveEvent = async (req, res) => {
  try {
    const eventId = parseInt(req.params.eventId, 10);
    const ev = await Event.findOne({ eventId });
    
    if (!ev) return res.status(404).json({ error: 'Event not found' });
    if (ev.status === 'approved') return res.status(400).json({ error: 'Already approved' });

    // Grant organizer role on-chain (idempotent)
    try {
      console.log(`📝 Granting organizer role to ${ev.organizer}...`);
      await blockchainService.grantOrganizerRole(ev.organizer);
      console.log(`✅ Organizer role confirmed for ${ev.organizer}`);
    } catch (roleError) {
      console.warn(`⚠️ Could not grant organizer role: ${roleError.message}`);
    }

    // ONLY update DB status - DO NOT register on-chain
    ev.status = 'approved';
    ev.approvedAt = new Date();
    ev.approvedBy = req.wallet;
    ev.rejectedReason = '';
    await ev.save();

    console.log(`✅ Event ${eventId} approved in DB (${ev.organizer} will register on-chain)`);
    
    res.json({ 
      success: true, 
      event: formatEvent(ev),
      message: 'Event approved. Organizer can now register on-chain and mint tickets.'
    });
    
  } catch (e) { 
    console.error('Approve event error:', e); 
    res.status(500).json({ error: 'Internal server error' }); 
  }
};
// Update onChainTxHash after organizer registers on-chain from frontend
export const updateOnChainTxHash = async (req, res) => {
  try {
    const eventId = parseInt(req.params.eventId, 10);
    const { txHash } = req.body;

    if (!txHash) {
      return res.status(400).json({ error: 'txHash is required' });
    }

    const ev = await Event.findOne({ eventId });
    if (!ev) return res.status(404).json({ error: 'Event not found' });

    // Only the event organizer can update this
    if (ev.organizer !== req.wallet.toLowerCase()) {
      return res.status(403).json({ error: 'Only the event organizer can update this' });
    }

    ev.onChainTxHash = txHash;
    await ev.save();

    console.log(`✅ Event ${eventId} onChainTxHash updated: ${txHash}`);

    res.json({ success: true, event: formatEvent(ev) });
  } catch (e) {
    console.error('Update onChainTxHash error:', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};
export const rejectEvent = async (req, res) => {
    try {
        const eventId = parseInt(req.params.eventId, 10);
        const reason = String(req.body.reason || 'No reason').slice(0, 500);
        const ev = await Event.findOneAndUpdate(
            { eventId },
            { status: 'rejected', rejectedReason: reason },
            { new: true }
        );
        if (!ev) return res.status(404).json({ error: 'Not found' });
        res.json({ success: true, event: formatEvent(ev) });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Internal' }); }
};

export const getPendingEvents = async (_req, res) => {
    try {
        const events = await Event.find({ status: 'pending' }).sort({ createdAt: 1 });
        res.json({ success: true, events: events.map(formatEvent), count: events.length });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Internal' }); }
};

/** Active marketplace listings (escrow) for tickets indexed to this event — for organizer cleanup UX. */
export const getEventMarketplaceEscrow = async (req, res) => {
    try {
        const eventId = parseInt(req.params.eventId, 10);
        if (!Number.isFinite(eventId)) return res.status(400).json({ error: 'Invalid eventId' });
        const tokenIds = await collectEscrowedListingTokenIdsForEvent(eventId);
        let chainEventInactive = false;
        try {
            const info = await blockchainService.getEventInfo(eventId);
            chainEventInactive = Boolean(info && !info.active);
        } catch { /* ignore */ }
        res.json({
            success: true,
            eventId,
            tokenIds,
            count: tokenIds.length,
            maxCancelBatch: MARKETPLACE_MAX_CANCEL_BATCH,
            chainEventInactive,
        });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Internal' });
    }
};

export const getAllEventsAdmin = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(200, parseInt(req.query.limit) || 50);
        const filter = {};
        if (req.query.status) filter.status = req.query.status;
        if (req.query.organizer) filter.organizer = req.query.organizer.toLowerCase();

        const [events, total] = await Promise.all([
            Event.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
            Event.countDocuments(filter),
        ]);
        res.json({ success: true, events: events.map(formatEvent), page, limit, total });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Internal' }); }
};

export const getOrganizerAnalytics = async (req, res) => {
    try {
        const organizerWallet = req.wallet.toLowerCase();
        
        // 1. Get all events for this organizer
        const events = await Event.find({ organizer: organizerWallet }).sort({ date: 1 });
        
        const eventIds = events.map(e => e.eventId);
        
        // 2. Fetch all tickets for these events
        const tickets = await Ticket.find({ eventId: { $in: eventIds } }).lean();
        
        // Group tickets by eventId
        const ticketsByEvent = {};
        for (const t of tickets) {
            if (!ticketsByEvent[t.eventId]) {
                ticketsByEvent[t.eventId] = [];
            }
            ticketsByEvent[t.eventId].push(t);
        }
        
        // 3. Fetch all listings for these tickets (to calculate resales)
        const tokenIds = tickets.map(t => t.tokenId);
        const listings = await Listing.find({ tokenId: { $in: tokenIds } }).lean();
        
        // Group listings by tokenId
        const listingsByToken = {};
        for (const l of listings) {
            if (!listingsByToken[l.tokenId]) {
                listingsByToken[l.tokenId] = [];
            }
            listingsByToken[l.tokenId].push(l);
        }
        
        // 4. Fetch all refund records for these events
        const refunds = await RefundRecord.find({ eventId: { $in: eventIds } }).lean();
        
        // Group refunds by eventId
        const refundsByEvent = {};
        for (const r of refunds) {
            if (!refundsByEvent[r.eventId]) {
                refundsByEvent[r.eventId] = [];
            }
            refundsByEvent[r.eventId].push(r);
        }
        
        // Aggregate statistics per event
        let totalLifetimeRevenue = 0;
        let totalTicketsSold = 0;
        let totalRoyaltyEarnings = 0;
        let totalActiveListings = 0;
        let totalRefundImpact = 0;
        let totalPendingRefunds = 0;
        
        const perEventStats = [];
        
        for (const ev of events) {
            const evTickets = ticketsByEvent[ev.eventId] || [];
            const evRefunds = refundsByEvent[ev.eventId] || [];
            
            // Tickets Sold: how many tickets are in DB (since they are minted when bought)
            const ticketsMinted = evTickets.length;
            const ticketsSold = ticketsMinted; // Minted upon primary purchase
            const remainingInventory = Math.max(0, ev.maxTickets - ticketsMinted);
            
            // Calculate primary sales revenue
            const ticketPriceFloat = parseFloat(ev.ticketPrice) || 0;
            const primaryRevenue = ticketsSold * ticketPriceFloat;
            
            // Resale statistics
            let activeResaleListings = 0;
            let resaleRoyaltyRevenue = 0;
            
            for (const t of evTickets) {
                const tokenListings = listingsByToken[t.tokenId] || [];
                for (const l of tokenListings) {
                    if (l.active) {
                        activeResaleListings++;
                    } else if (l.soldAt) {
                        // Resale transaction: calculate royalty
                        const priceFloat = parseFloat(l.price) || 0;
                        const royaltyBps = ev.royaltyBps || 0;
                        const royalty = priceFloat * (royaltyBps / 10000);
                        resaleRoyaltyRevenue += royalty;
                    }
                }
            }
            
            // Refund statistics
            let refundImpact = 0;
            let pendingRefunds = 0;
            
            for (const r of evRefunds) {
                const amountEthFloat = parseFloat(r.amountEth) || 0;
                const partialRefundRatio = (r.partialRefundBps || 10000) / 10000;
                const calculatedRefundAmount = amountEthFloat * partialRefundRatio;
                
                if (r.status === 'paid' || r.status === 'partially_paid') {
                    refundImpact += calculatedRefundAmount;
                } else if (r.status === 'pending' || r.status === 'approved') {
                    pendingRefunds += calculatedRefundAmount;
                }
            }
            
            const combinedEarnings = primaryRevenue + resaleRoyaltyRevenue - refundImpact;
            
            // Global aggregates
            totalTicketsSold += ticketsSold;
            totalRoyaltyEarnings += resaleRoyaltyRevenue;
            totalActiveListings += activeResaleListings;
            totalRefundImpact += refundImpact;
            totalPendingRefunds += pendingRefunds;
            totalLifetimeRevenue += combinedEarnings;
            
            perEventStats.push({
                eventId: ev.eventId,
                name: ev.name,
                status: ev.status,
                chainLifecycle: ev.chainLifecycle,
                isActive: ev.isActive,
                maxTickets: ev.maxTickets,
                ticketPrice: ev.ticketPrice,
                ticketsMinted,
                ticketsSold,
                remainingInventory,
                activeResaleListings,
                primaryRevenue: primaryRevenue.toFixed(4),
                resaleRoyaltyRevenue: resaleRoyaltyRevenue.toFixed(4),
                combinedEarnings: combinedEarnings.toFixed(4),
                refundImpact: refundImpact.toFixed(4),
                pendingRefunds: pendingRefunds.toFixed(4)
            });
        }
        
        res.json({
            success: true,
            summary: {
                totalLifetimeRevenue: totalLifetimeRevenue.toFixed(4),
                totalTicketsSold,
                totalRoyaltyEarnings: totalRoyaltyEarnings.toFixed(4),
                totalActiveListings,
                totalRefundImpact: totalRefundImpact.toFixed(4),
                totalPendingRefunds: totalPendingRefunds.toFixed(4)
            },
            events: perEventStats
        });
    } catch (e) {
        console.error('getOrganizerAnalytics error:', e);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const addEventValidator = async (req, res) => {
    try {
        const eventId = parseInt(req.params.eventId, 10);
        const { address } = req.body;
        if (Number.isNaN(eventId) || !address) {
            return res.status(400).json({ error: 'eventId and address are required' });
        }

        const event = await Event.findOne({ eventId });
        if (!event) return res.status(404).json({ error: 'Event not found' });

        // Authorization check: organizer or admin
        if (event.organizer.toLowerCase() !== req.wallet.toLowerCase() && req.role !== 'admin') {
            return res.status(403).json({ error: 'Not authorized to manage this event validators' });
        }

        const normalizedAddress = address.trim().toLowerCase();
        if (!event.validators) event.validators = [];
        
        if (!event.validators.includes(normalizedAddress)) {
            event.validators.push(normalizedAddress);
            await event.save();
        }

        res.json({ success: true, validators: event.validators });
    } catch (e) {
        console.error('addEventValidator error:', e);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const removeEventValidator = async (req, res) => {
    try {
        const eventId = parseInt(req.params.eventId, 10);
        const address = req.params.address;
        if (Number.isNaN(eventId) || !address) {
            return res.status(400).json({ error: 'eventId and address are required' });
        }

        const event = await Event.findOne({ eventId });
        if (!event) return res.status(404).json({ error: 'Event not found' });

        // Authorization check: organizer or admin
        if (event.organizer.toLowerCase() !== req.wallet.toLowerCase() && req.role !== 'admin') {
            return res.status(403).json({ error: 'Not authorized to manage this event validators' });
        }

        const normalizedAddress = address.trim().toLowerCase();
        if (event.validators) {
            event.validators = event.validators.filter(val => val.toLowerCase() !== normalizedAddress);
            await event.save();
        }

        res.json({ success: true, validators: event.validators || [] });
    } catch (e) {
        console.error('removeEventValidator error:', e);
        res.status(500).json({ error: 'Internal server error' });
    }
};
