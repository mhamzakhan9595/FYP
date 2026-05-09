import Ticket from '../models/Ticket.js';
import blockchainService from '../services/blockchainService.js';  // CORRECT

// =========================
// Tickets Controller (READ-ONLY)
// =========================

// Get all tickets owned by a wallet (cache only)
export const getOwnedTickets = async (req, res) => {
  try {
    const { wallet } = req.params;
    if (!wallet) return res.status(400).json({ error: 'Wallet address is required' });

    const tickets = await Ticket.find({ owner: wallet.toLowerCase() })
      .populate('eventId', 'name date venue maxResalePrice');

    const response = tickets.map(ticket => ({
      tokenId: ticket.tokenId,
      eventId: ticket.eventId,
      owner: ticket.owner,  // Corrected to use 'owner'

      isUsed: ticket.isUsed,
      ticketState: ticket.ticketState || 'active',
      refundState: ticket.refundState || 'none',
      resaleCount: ticket.resaleCount,
      maxResales: ticket.maxResales,
      maxResalePrice: ticket.maxResalePrice,
      createdAt: ticket.createdAt,
      lastUpdated: ticket.lastUpdated,
      source: 'cache',
      verification: {
        suggested: true,
        endpoint: `/api/tickets/verify/${ticket.tokenId}`
      }
    }));

    res.json({
      success: true,
      tickets: response,
      metadata: {
        source: 'cache',
        count: response.length,
        note: 'For authoritative blockchain verification, use the verification endpoint',
        cacheTimestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('Get owned tickets error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get single ticket details (cache only)
export const getTicketDetails = async (req, res) => {
  try {
    const { tokenId } = req.params;
    const ticket = await Ticket.findOne({ tokenId: parseInt(tokenId) })
      .populate('eventId', 'name description date venue maxResalePrice');

    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

    // Optional: fetch blockchain verification (read-only)
    let blockchainVerified = {};
    try {
      const [owner, resaleCount, isUsable, maxResales, eventId] = await Promise.all([
        blockchainService.getOwner(parseInt(tokenId)),
        blockchainService.getResaleCount(parseInt(tokenId)),
        blockchainService.isTicketUsable(parseInt(tokenId)),
        blockchainService.getMaxResales(parseInt(tokenId)),
        blockchainService.getEventId(parseInt(tokenId))
      ]);
      blockchainVerified = { owner, resaleCount, isUsable, maxResales, eventId };
    } catch (error) {
      console.error(`Blockchain read error for ticket ${tokenId}:`, error);
    }

    res.json({
      success: true,
      ticket: {
        tokenId: ticket.tokenId,
        event: ticket.eventId,
        owner: ticket.owner,
        currentOwner: ticket.currentOwner,
        isUsed: ticket.isUsed,
        ticketState: ticket.ticketState || 'active',
        refundState: ticket.refundState || 'none',
        resaleCount: ticket.resaleCount,
        maxResales: ticket.maxResales,
        maxResalePrice: ticket.maxResalePrice,
        usedAt: ticket.usedAt,
        createdAt: ticket.createdAt,
        lastUpdated: ticket.lastUpdated,
        source: 'cache',
        blockchainVerified
      }
    });

  } catch (error) {
    console.error('Get ticket details error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Verify ticket directly on-chain (read-only)
export const verifyTicketOnChain = async (req, res) => {
  try {
    const { tokenId } = req.params;

    const [owner, resaleCount, maxResales, eventId, isUsable] = await Promise.all([
      blockchainService.getOwner(parseInt(tokenId)),
      blockchainService.getResaleCount(parseInt(tokenId)),
      blockchainService.getMaxResales(parseInt(tokenId)),
      blockchainService.getEventId(parseInt(tokenId)),
      blockchainService.isTicketUsable(parseInt(tokenId))
    ]);

    if (!owner) return res.status(404).json({ error: 'Ticket not found on blockchain' });

    res.json({
      success: true,
      ticket: {
        tokenId: parseInt(tokenId),
        owner: owner,
        resaleCount,
        maxResales,
        eventId,
        isUsable,
        source: 'blockchain',
        verifiedAt: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('Verify ticket error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
