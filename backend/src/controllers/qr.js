import Ticket from '../models/Ticket.js';
import Event  from '../models/Event.js';
import CryptoJS from 'crypto-js';
import blockchainService from '../services/blockchainService.js';

/* ─── shared: resolve organizer wallet ──────────────────────────────────── */
async function getEventOrganizerWallet(eventId) {
    try {
        const ev = await Event.findOne({ eventId }).select('organizer').lean();
        if (ev?.organizer) return ev.organizer.toLowerCase();
    } catch { /* fall through */ }
    try {
        const info = await blockchainService.getEventInfo(eventId);
        if (info?.organizer) return info.organizer.toLowerCase();
    } catch { /* ignore */ }
    return null;
}

export const generateQR = async (req, res) => {
    try {
        const tokenId = parseInt(req.params.tokenId, 10);
        if (Number.isNaN(tokenId)) return res.status(400).json({ error: 'Bad tokenId' });

        const ticket = await Ticket.findOne({ tokenId });
        if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

        // Authorization: admin OR on-chain validator OR event organizer OR ticket owner
        let isAuthorized = false;
        if (req.role === 'admin') {
            isAuthorized = true;
        } else {
            // On-chain validator for this event
            try {
                isAuthorized = await blockchainService.nft.eventValidators(
                    ticket.eventId, req.wallet.toLowerCase()
                );
            } catch { isAuthorized = false; }

            if (!isAuthorized) {
                // Event organizer
                try {
                    const eventInfo = await blockchainService.getEventInfo(ticket.eventId);
                    isAuthorized = eventInfo?.organizer?.toLowerCase() === req.wallet.toLowerCase();
                } catch { isAuthorized = false; }
            }

            if (!isAuthorized) {
                // Ticket owner (attendee generating their own QR)
                try {
                    const onChainOwner = await blockchainService.getOwner(tokenId);
                    isAuthorized = onChainOwner.toLowerCase() === req.wallet.toLowerCase();
                } catch { isAuthorized = false; }
            }
        }

        if (!isAuthorized) {
            return res.status(403).json({ error: 'Not authorized to scan this ticket' });
        }

        if (ticket.isUsed) return res.status(400).json({ error: 'Ticket already used' });

        // Guard: reject if the ticket is still organizer inventory (never sold to a user)
        const organizerWallet = await getEventOrganizerWallet(ticket.eventId);
        if (organizerWallet && ticket.owner === organizerWallet) {
            return res.status(422).json({
                error: 'This ticket has not been purchased by an attendee yet',
            });
        }

        const usable = await blockchainService.isTicketUsable(tokenId);
        if (!usable) return res.status(400).json({ error: 'Ticket not usable on-chain' });

        const t       = Math.floor(Date.now() / 60000);
        const payload = `${tokenId}:${t}`;
        const hmac    = CryptoJS.HmacSHA256(payload, ticket.qrSecret).toString();

        res.json({
            success:   true,
            qrData:    { tokenId, t, hmac },
            expiresIn: 60 - Math.floor((Date.now() % 60000) / 1000),
        });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Internal' }); }
};

export const verifyQR = async (req, res) => {
    try {
        const { tokenId, t, hmac } = req.body;
        if (!Number.isInteger(tokenId) || !Number.isInteger(t) || typeof hmac !== 'string') {
            return res.status(400).json({ error: 'tokenId, t, hmac required' });
        }

        const ticket = await Ticket.findOne({ tokenId });
        if (!ticket) return res.status(404).json({ error: 'Not found' });

        // ── Authorization: admin / on-chain validator / organizer ─────────
        let isAuthorized = false;
        if (req.role === 'admin') {
            isAuthorized = true;
        } else {
            try {
                isAuthorized = await blockchainService.nft.eventValidators(
                    ticket.eventId, req.wallet.toLowerCase()
                );
            } catch { isAuthorized = false; }

            if (!isAuthorized) {
                try {
                    const eventInfo = await blockchainService.getEventInfo(ticket.eventId);
                    isAuthorized = eventInfo?.organizer?.toLowerCase() === req.wallet.toLowerCase();
                    if (!isAuthorized) {
                        const onChainOwner = await blockchainService.getOwner(tokenId);
                        isAuthorized = onChainOwner.toLowerCase() === req.wallet.toLowerCase();
                    }
                } catch { isAuthorized = false; }
            }
        }

        if (!isAuthorized) {
            return res.status(403).json({ error: 'Not authorized to verify this ticket' });
        }

        // ── Inventory guard ───────────────────────────────────────────────
        // Prevent validating a ticket that was never sold to an attendee.
        const organizerWallet = await getEventOrganizerWallet(ticket.eventId);
        if (organizerWallet && ticket.owner === organizerWallet) {
            return res.status(422).json({
                error: 'Ticket is still organizer inventory — not purchased by any attendee',
            });
        }

        // ── Refund guard ──────────────────────────────────────────────────
        if (ticket.refundState === 'refunded') {
            return res.status(422).json({
                error: 'Ticket has been refunded and is no longer valid for entry',
            });
        }

        if (ticket.isUsed) return res.status(400).json({ error: 'Already used', usedAt: ticket.usedAt });

        const usable = await blockchainService.isTicketUsable(tokenId);
        if (!usable) {
            ticket.$isBlockchainUpdate = true;
            ticket.isUsed   = true;
            ticket.usedAt   = new Date();
            await ticket.save();
            return res.status(400).json({ error: 'Not usable on-chain' });
        }

        const now = Math.floor(Date.now() / 60000);
        if (Math.abs(t - now) > 1) return res.status(400).json({ error: 'QR expired' });

        const expected = CryptoJS.HmacSHA256(`${tokenId}:${t}`, ticket.qrSecret).toString();

        // Constant-time comparison
        if (hmac.length !== expected.length) return res.status(401).json({ error: 'Bad HMAC' });
        let diff = 0;
        for (let i = 0; i < hmac.length; i++) diff |= hmac.charCodeAt(i) ^ expected.charCodeAt(i);
        if (diff !== 0) return res.status(401).json({ error: 'Bad HMAC' });

        ticket.$isBlockchainUpdate = true;
        ticket.isUsed       = true;
        ticket.usedAt       = new Date();
        ticket.ticketState  = 'used';
        await ticket.save();

        try {
            await blockchainService.markTicketUsed(tokenId);
        } catch (e) {
            ticket.$isBlockchainUpdate = true;
            ticket.isUsed      = false;
            ticket.usedAt      = undefined;
            ticket.ticketState = 'active';
            await ticket.save();
            console.error('markTicketUsed failed:', e.message);
            return res.status(500).json({ error: 'On-chain finalization failed' });
        }

        res.json({ success: true, ticket: { tokenId, eventId: ticket.eventId, validatedAt: ticket.usedAt } });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Internal' }); }
};
