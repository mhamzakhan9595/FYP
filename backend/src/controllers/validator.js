/**
 * validator.js — Validator Controller (FIXED)
 *
 * KEY FIX: Validators should ONLY see / count tickets that have been
 * purchased by actual attendees.  "Organizer inventory" tickets — i.e.
 * tickets whose `owner` field still equals the event organizer's wallet —
 * must be excluded from every validator endpoint.
 *
 * Rule table:
 *  ┌──────────────────────────────────────────────────┬──────────┐
 *  │ Ticket state                                     │ Visible? │
 *  ├──────────────────────────────────────────────────┼──────────┤
 *  │ owner === organizer (unsold inventory)           │   NO     │
 *  │ owner === user wallet, active                    │   YES    │
 *  │ owner === user wallet, already used              │   YES    │
 *  │ owner === user wallet, listed on marketplace     │   YES    │
 *  │ refundState === 'refunded'                       │   NO     │
 *  └──────────────────────────────────────────────────┴──────────┘
 */

import Event   from '../models/Event.js';
import Ticket  from '../models/Ticket.js';
import blockchainService from '../services/blockchainService.js';

/* ─── shared helper ─────────────────────────────────────────────────────── */

/**
 * Returns the organizer wallet (lowercase) for a given eventId.
 * Prefers the DB Event document (fast, no RPC), falls back to on-chain.
 */
async function getOrganizerWallet(eventId) {
    try {
        const ev = await Event.findOne({ eventId }).select('organizer').lean();
        if (ev?.organizer) return ev.organizer.toLowerCase();
    } catch { /* fall through */ }

    // Blockchain fallback
    try {
        const info = await blockchainService.getEventInfo(eventId);
        if (info?.organizer) return info.organizer.toLowerCase();
    } catch { /* ignore */ }

    return null;
}

/**
 * Returns true when the caller is authorized to act as a validator for this
 * event (on-chain validator mapping, organizer, or platform admin).
 */
async function isValidatorAuthorized(eventId, wallet, role) {
    // Platform admin — always authorized
    if (role === 'admin') return true;

    // On-chain eventValidators mapping
    try {
        const onChain = await blockchainService.nft.eventValidators(eventId, wallet);
        if (onChain) return true;
    } catch { /* ignore */ }

    // Event organizer
    try {
        const eventInfo = await blockchainService.getEventInfo(eventId);
        if (eventInfo?.organizer?.toLowerCase() === wallet) return true;
    } catch { /* ignore */ }

    return false;
}

/* ─── Controllers ────────────────────────────────────────────────────────── */

/**
 * GET /api/validator/events
 *
 * Returns events where the authenticated wallet is registered as an on-chain
 * validator.  Only events whose status is approved/active are checked.
 */
export const getValidatorEvents = async (req, res) => {
    try {
        const wallet = req.wallet.toLowerCase();

        const events = await Event.find({
            status: { $in: ['approved', 'active'] },
        })
            .select('_id eventId name date venue coverImageUrl status')
            .lean();

        if (!events.length) return res.json({ success: true, events: [] });

        // Batch-check on-chain validator status
        const BATCH = 10;
        const authorized = [];

        for (let i = 0; i < events.length; i += BATCH) {
            const batch = events.slice(i, i + BATCH);
            const checks = await Promise.allSettled(
                batch.map(async (evt) => {
                    try {
                        const isValidator = await blockchainService.nft.eventValidators(
                            evt.eventId,
                            wallet
                        );
                        return { evt, isValidator };
                    } catch {
                        return { evt, isValidator: false };
                    }
                })
            );
            for (const result of checks) {
                if (result.status === 'fulfilled' && result.value.isValidator) {
                    authorized.push(result.value.evt);
                }
            }
        }

        res.json({ success: true, events: authorized });
    } catch (e) {
        console.error('getValidatorEvents error:', e);
        res.status(500).json({ error: 'Failed to fetch validator events' });
    }
};

/**
 * GET /api/validator/events/:eventId/tickets
 *
 * Returns tickets for a given event that are actually owned by users
 * (i.e. NOT still in organizer inventory).
 *
 * Query params:
 *   ?filter=all|active|used   (default: all)
 *   ?page=1&limit=50
 */
export const getValidatorEventTickets = async (req, res) => {
    try {
        const wallet  = req.wallet.toLowerCase();
        const eventId = parseInt(req.params.eventId, 10);

        if (Number.isNaN(eventId)) {
            return res.status(400).json({ error: 'Invalid eventId' });
        }

        // ── Authorization ────────────────────────────────────────────────
        const authorized = await isValidatorAuthorized(eventId, wallet, req.role);
        if (!authorized) {
            return res.status(403).json({ error: 'Not authorized as validator for this event' });
        }

        // ── Resolve organizer wallet to exclude inventory ─────────────────
        const organizerWallet = await getOrganizerWallet(eventId);

        // ── Build DB query ────────────────────────────────────────────────
        const filter    = req.query.filter || 'all';
        const page      = Math.max(1, parseInt(req.query.page,  10) || 1);
        const limit     = Math.min(100, parseInt(req.query.limit, 10) || 50);

        const query = { eventId };

        // Exclude tickets still held by the organizer (unsold inventory)
        if (organizerWallet) {
            query.owner = { $ne: organizerWallet };
        }

        // Exclude fully-refunded tickets (attendee no longer has a valid entry)
        query.refundState = { $nin: ['refunded'] };

        if (filter === 'active') query.isUsed = false;
        if (filter === 'used')   query.isUsed = true;

        const [tickets, total] = await Promise.all([
            Ticket.find(query)
                .select('tokenId eventId owner isUsed usedAt ticketState refundState')
                .sort({ tokenId: 1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            Ticket.countDocuments(query),
        ]);

        res.json({
            success: true,
            tickets,
            pagination: { page, limit, total, pages: Math.ceil(total / limit) },
        });
    } catch (e) {
        console.error('getValidatorEventTickets error:', e);
        res.status(500).json({ error: 'Failed to fetch tickets' });
    }
};

/**
 * GET /api/validator/events/:eventId/stats
 *
 * Returns quick stats (total, used, remaining) for the validator panel header.
 * ONLY counts user-purchased tickets — organizer inventory is excluded.
 */
export const getValidatorEventStats = async (req, res) => {
    try {
        const wallet  = req.wallet.toLowerCase();
        const eventId = parseInt(req.params.eventId, 10);

        if (Number.isNaN(eventId)) {
            return res.status(400).json({ error: 'Invalid eventId' });
        }

        // ── Authorization ────────────────────────────────────────────────
        const authorized = await isValidatorAuthorized(eventId, wallet, req.role);
        if (!authorized) {
            return res.status(403).json({ error: 'Not authorized as validator for this event' });
        }

        // ── Resolve organizer wallet ──────────────────────────────────────
        const organizerWallet = await getOrganizerWallet(eventId);

        // Base filter: user-owned, non-refunded tickets only
        const baseQuery = { eventId };
        if (organizerWallet) {
            baseQuery.owner = { $ne: organizerWallet };
        }
        baseQuery.refundState = { $nin: ['refunded'] };

        const [total, used] = await Promise.all([
            Ticket.countDocuments(baseQuery),
            Ticket.countDocuments({ ...baseQuery, isUsed: true }),
        ]);

        res.json({
            success: true,
            stats: { total, used, remaining: total - used },
        });
    } catch (e) {
        console.error('getValidatorEventStats error:', e);
        res.status(500).json({ error: 'Failed to fetch stats' });
    }
};
