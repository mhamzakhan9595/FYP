import Ticket from '../models/Ticket.js';
import CryptoJS from 'crypto-js';
import blockchainService from '../services/blockchainService.js';

export const generateQR = async (req, res) => {
    try {
        const tokenId = parseInt(req.params.tokenId, 10);
        if (Number.isNaN(tokenId)) return res.status(400).json({ error: 'Bad tokenId' });

        const ticket = await Ticket.findOne({ tokenId });
        if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

        // FIX CR-7: Ownership check on-chain (authoritative)
        let onChainOwner;
        try { onChainOwner = await blockchainService.getOwner(tokenId); }
        catch { return res.status(500).json({ error: 'Chain read failed' }); }

        if (onChainOwner.toLowerCase() !== req.wallet.toLowerCase() && req.role !== 'admin') {
            return res.status(403).json({ error: 'Not your ticket' });
        }

        if (ticket.isUsed) return res.status(400).json({ error: 'Ticket already used' });

        const usable = await blockchainService.isTicketUsable(tokenId);
        if (!usable) return res.status(400).json({ error: 'Ticket not usable on-chain' });

        const t = Math.floor(Date.now() / 60000);
        const payload = `${tokenId}:${t}`;
        const hmac = CryptoJS.HmacSHA256(payload, ticket.qrSecret).toString();

        res.json({
            success: true,
            qrData: { tokenId, t, hmac },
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
        if (ticket.isUsed) return res.status(400).json({ error: 'Already used', usedAt: ticket.usedAt });

        const usable = await blockchainService.isTicketUsable(tokenId);
        if (!usable) {
            ticket.$isBlockchainUpdate = true;
            ticket.isUsed = true; ticket.usedAt = new Date();
            await ticket.save();
            return res.status(400).json({ error: 'Not usable on-chain' });
        }

        const now = Math.floor(Date.now() / 60000);
        if (Math.abs(t - now) > 1) return res.status(400).json({ error: 'QR expired' });

        const expected = CryptoJS.HmacSHA256(`${tokenId}:${t}`, ticket.qrSecret).toString();

        // Constant-time comparison
        if (hmac.length !== expected.length) return res.status(401).json({ error: 'Bad HMAC' });
        let diff = 0; for (let i = 0; i < hmac.length; i++) diff |= hmac.charCodeAt(i) ^ expected.charCodeAt(i);
        if (diff !== 0) return res.status(401).json({ error: 'Bad HMAC' });

        ticket.$isBlockchainUpdate = true;
        ticket.isUsed = true;
        ticket.usedAt = new Date();
        ticket.ticketState = 'used';
        await ticket.save();

        try {
            await blockchainService.markTicketUsed(tokenId);
        } catch (e) {
            ticket.$isBlockchainUpdate = true;
            ticket.isUsed = false;
            ticket.usedAt = undefined;
            ticket.ticketState = 'active';
            await ticket.save();
            console.error('markTicketUsed failed:', e.message);
            return res.status(500).json({ error: 'On-chain finalization failed' });
        }

        res.json({ success: true, ticket: { tokenId, eventId: ticket.eventId, validatedAt: ticket.usedAt } });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Internal' }); }
};


