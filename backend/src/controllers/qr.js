import Ticket from '../models/Ticket.js';
import CryptoJS from 'crypto-js';
import blockchainService from '../services/blockchainService.js';

// ─────────────────────────────────────────────────────────────────────────────
// CHANGES FROM ORIGINAL:
//
// verifyQR() — SEC-05 fix:
//   Before: marked ticket.isUsed = true in MongoDB, then stopped.
//           Blockchain still showed ticket as valid after entry.
//           A second scanner at another gate would accept the same ticket.
//
//   After:  MongoDB update happens first (fast, local).
//           Then markTicketUsed() is called on-chain to finalize.
//           If the on-chain call fails, MongoDB is rolled back.
//           This keeps both sources of truth in sync.
//
// generateQR() — no logic changes, added clearer error messages only.
// ─────────────────────────────────────────────────────────────────────────────

// ------------------------------
// Generate QR
// ------------------------------
export const generateQR = async (req, res) => {
  try {
    const { tokenId } = req.params;

    // 1. Check MongoDB first (fast local check)
    const ticket = await Ticket.findOne({ tokenId: parseInt(tokenId) });
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    if (ticket.isUsed) {
      return res.status(400).json({
        error: 'Ticket has already been used',
        usedAt: ticket.usedAt
      });
    }

    // 2. Cross-check with blockchain (authoritative source)
    const isUsable = await blockchainService.isTicketUsable(tokenId);
    if (!isUsable) {
      // Blockchain says used but MongoDB doesn't — sync MongoDB
      ticket.$isBlockchainUpdate = true;
      ticket.isUsed = true;
      ticket.usedAt = new Date();
      await ticket.save();
      return res.status(400).json({ error: 'Ticket not usable on blockchain' });
    }

    // 3. Generate rotating HMAC QR payload
    const currentTime  = Math.floor(Date.now() / 1000);
    const timeWindow   = Math.floor(currentTime / 60); // rotates every 60s
    const payload      = `${tokenId}:${timeWindow}`;
    const hmac         = CryptoJS.HmacSHA256(payload, ticket.qrSecret).toString();

    res.json({
      success:   true,
      qrData:    { tokenId: parseInt(tokenId), t: timeWindow, hmac },
      expiresIn: 60 - (currentTime % 60),
      note:      'QR code valid for current 60-second window only'
    });

  } catch (error) {
    console.error('Generate QR error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ------------------------------
// Verify QR
// ------------------------------
export const verifyQR = async (req, res) => {
  try {
    const { tokenId, t, hmac } = req.body;

    // 1. Basic input validation
    if (!tokenId || !t || !hmac) {
      return res.status(400).json({
        error: 'Token ID, timestamp, and HMAC are required'
      });
    }

    // 2. Check MongoDB
    const ticket = await Ticket.findOne({ tokenId: parseInt(tokenId) });
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    if (ticket.isUsed) {
      return res.status(400).json({
        success: false,
        error:   'Ticket has already been used',
        usedAt:  ticket.usedAt
      });
    }

    // 3. Check blockchain (prevents stale MongoDB from allowing re-entry)
    const isUsable = await blockchainService.isTicketUsable(tokenId);
    if (!isUsable) {
      // Sync MongoDB to match blockchain
      ticket.$isBlockchainUpdate = true;
      ticket.isUsed = true;
      ticket.usedAt = new Date();
      await ticket.save();
      return res.status(400).json({
        success: false,
        error:   'Ticket marked as used on blockchain'
      });
    }

    // 4. Validate time window — allow ±1 window (handles clock skew)
    const currentTimeWindow = Math.floor(Date.now() / 1000 / 60);
    if (Math.abs(t - currentTimeWindow) > 1) {
      return res.status(400).json({
        success: false,
        error:   'QR code expired'
      });
    }

    // 5. Validate HMAC
    const payload      = `${tokenId}:${t}`;
    const expectedHmac = CryptoJS.HmacSHA256(payload, ticket.qrSecret).toString();
    if (hmac !== expectedHmac) {
      return res.status(401).json({
        success: false,
        error:   'Invalid QR code'
      });
    }

    // ── All checks passed — mark ticket as used ────────────────────────────

    // 6. Mark as used in MongoDB first
    ticket.$isBlockchainUpdate = true;
    ticket.isUsed = true;
    ticket.usedAt = new Date();
    await ticket.save();

    // 7. Finalize on-chain — THIS WAS MISSING BEFORE (SEC-05)
    //    If this fails, roll back the MongoDB change so state stays consistent.
    try {
      await blockchainService.markTicketUsed(tokenId);
    } catch (chainError) {
      console.error(`❌ On-chain markTicketUsed failed for token ${tokenId}:`, chainError.message);

      // Roll back MongoDB — ticket is NOT confirmed as used
      ticket.$isBlockchainUpdate = true;
      ticket.isUsed = false;
      ticket.usedAt = undefined;
      await ticket.save();

      return res.status(500).json({
        success: false,
        error:   'Ticket validation failed — could not finalize on blockchain. Please try again.'
      });
    }

    // 8. Both MongoDB and blockchain are now in sync — return success
    res.json({
      success: true,
      message: 'Ticket validated successfully',
      ticket:  {
        tokenId:     ticket.tokenId,
        eventId:     ticket.eventId,
        validatedAt: ticket.usedAt.toISOString(),
      }
    });

  } catch (error) {
    console.error('Verify QR error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};