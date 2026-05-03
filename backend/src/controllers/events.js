import Event from '../models/Event.js';
import Counter from '../models/Counter.js';
import blockchainService from '../services/blockchainService.js';

const formatEvent = (e) => ({
    eventId: e.eventId, name: e.name, description: e.description, organizer: e.organizer,
    date: e.date, venue: e.venue, maxTickets: e.maxTickets, ticketPrice: e.ticketPrice,
    maxResalePrice: e.maxResalePrice, royaltyBps: e.royaltyBps, maxResales: e.maxResales,
    isActive: e.isActive, status: e.status, rejectedReason: e.rejectedReason,
    approvedAt: e.approvedAt, approvedBy: e.approvedBy,
    onChainTxHash: e.onChainTxHash, createdAt: e.createdAt,
});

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
                maxResalePrice = '0', royaltyBps = 500, maxResales = 3 } = req.body;

        if (!name || !description || !date || !venue || !maxTickets || !ticketPrice) {
            return res.status(400).json({ error: 'All fields required' });
        }
        if (Number(maxTickets) <= 0) return res.status(400).json({ error: 'maxTickets > 0' });
        if (parseFloat(ticketPrice) <= 0) return res.status(400).json({ error: 'ticketPrice > 0' });

        const eventId = await getNextEventId();

        const ev = await Event.create({
            eventId, name: String(name).slice(0, 200),
            description: String(description).slice(0, 5000),
            organizer: req.wallet, date: new Date(date), venue: String(venue).slice(0, 200),
            maxTickets: Number(maxTickets), ticketPrice: String(ticketPrice),
            maxResalePrice: String(maxResalePrice), royaltyBps: Number(royaltyBps),
            maxResales: Number(maxResales), status: 'pending',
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
        res.json({ success: true, events: events.map(formatEvent) });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Internal' }); }
};

export const getEventById = async (req, res) => {
    try {
        const ev = await Event.findOne({ eventId: parseInt(req.params.eventId, 10) });
        if (!ev) return res.status(404).json({ error: 'Not found' });
        if (ev.status !== 'approved' && req.wallet !== ev.organizer && req.role !== 'admin') {
            return res.status(404).json({ error: 'Not found' });
        }
        res.json({ success: true, event: formatEvent(ev) });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Internal' }); }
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
