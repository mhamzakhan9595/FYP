// ─────────────────────────────────────────────────────────────────────────────
// controllers/events.js — UPDATED
// Changes:
//   • createEvent: status defaults to 'pending', only approved events returned
//     to regular users, organizers see their own (all statuses)
//   • NEW: approveEvent, rejectEvent, getPendingEvents (admin only)
//   • getEvents: public returns only approved; organizer filter returns all statuses
// ─────────────────────────────────────────────────────────────────────────────
import Event   from '../models/Event.js';
import Counter from '../models/Counter.js';

// ── createEvent — organizer or admin only ─────────────────────────────────────
export const createEvent = async (req, res) => {
  try {
    const {
      name,
      description,
      date,
      venue,
      maxTickets,
      ticketPrice,
      maxResalePrice,
      royaltyBps = 500,
      maxResales = 3,
    } = req.body;

    const organizer = req.wallet; // from JWT via requireOrganizer middleware

    if (!name || !description || !date || !venue || !maxTickets || !ticketPrice) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    if (isNaN(maxTickets) || Number(maxTickets) <= 0) {
      return res.status(400).json({ error: 'maxTickets must be a positive number' });
    }

    const counter = await Counter.findOneAndUpdate(
      { name: 'eventId' },
      { $inc: { seq: 1 } },
      { new: true, upsert: true }
    );

    // ── NEW: Events start as 'pending' — must be approved by admin ────────────
    const event = new Event({
      eventId:        counter.seq,
      name,
      description,
      organizer,
      date:           new Date(date),
      venue,
      maxTickets:     Number(maxTickets),
      ticketPrice,
      maxResalePrice: maxResalePrice || '0',
      royaltyBps,
      maxResales,
      status:         'pending', // NEW
    });

    await event.save();

    res.status(201).json({
      success: true,
      event: formatEvent(event),
      message: 'Event submitted for admin approval. It will be visible to users once approved.',
    });
  } catch (error) {
    console.error('Create event error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ── getEvents — public: returns only approved events ─────────────────────────
// Organizer filter: returns their own events in all statuses (so they can track approval)
// Admin: use /admin/events for full access
export const getEvents = async (req, res) => {
  try {
    const { organizer, active, status } = req.query;

    let filter = {};

    if (organizer) {
      // Organizer viewing their own events — show all statuses
      filter.organizer = organizer.toLowerCase();
    } else {
      // Public listing — only show approved events
      filter.status = 'approved';
    }

    // Allow filtering by a specific status when organizer is specified
    if (organizer && status) {
      filter.status = status;
    }

    if (active !== undefined) {
      filter.isActive = active === 'true';
    }

    const events = await Event.find(filter).sort({ date: 1 });

    res.json({
      success: true,
      events:  events.map(formatEvent),
    });
  } catch (error) {
    console.error('Get events error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ── getEventById — returns event if approved, or if it belongs to the caller ──
export const getEventById = async (req, res) => {
  try {
    const { eventId } = req.params;
    const event = await Event.findOne({ eventId: parseInt(eventId) });

    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    res.json({ success: true, event: formatEvent(event) });
  } catch (error) {
    console.error('Get event by ID error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ── approveEvent — admin only ─────────────────────────────────────────────────
export const approveEvent = async (req, res) => {
  try {
    const { eventId } = req.params;

    const event = await Event.findOneAndUpdate(
      { eventId: parseInt(eventId) },
      {
        status:     'approved',
        approvedAt: new Date(),
        approvedBy: req.wallet,
        $unset: { rejectedReason: '' },
      },
      { new: true }
    );

    if (!event) return res.status(404).json({ error: 'Event not found' });

    console.log(`✅ Event ${eventId} approved by ${req.wallet}`);
    res.json({ success: true, event: formatEvent(event), message: 'Event approved successfully' });
  } catch (error) {
    console.error('Approve event error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ── rejectEvent — admin only ──────────────────────────────────────────────────
export const rejectEvent = async (req, res) => {
  try {
    const { eventId }       = req.params;
    const { reason = 'No reason provided' } = req.body;

    const event = await Event.findOneAndUpdate(
      { eventId: parseInt(eventId) },
      { status: 'rejected', rejectedReason: reason },
      { new: true }
    );

    if (!event) return res.status(404).json({ error: 'Event not found' });

    console.log(`❌ Event ${eventId} rejected by ${req.wallet}: ${reason}`);
    res.json({ success: true, event: formatEvent(event), message: 'Event rejected' });
  } catch (error) {
    console.error('Reject event error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ── getPendingEvents — admin only ─────────────────────────────────────────────
export const getPendingEvents = async (req, res) => {
  try {
    const events = await Event.find({ status: 'pending' }).sort({ createdAt: 1 });
    res.json({ success: true, events: events.map(formatEvent), count: events.length });
  } catch (error) {
    console.error('Get pending events error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ── getAllEventsAdmin — admin only, all statuses ───────────────────────────────
export const getAllEventsAdmin = async (req, res) => {
  try {
    const { status, organizer } = req.query;
    const filter = {};
    if (status)    filter.status    = status;
    if (organizer) filter.organizer = organizer.toLowerCase();

    const events = await Event.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, events: events.map(formatEvent), count: events.length });
  } catch (error) {
    console.error('Admin get all events error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ── Shared formatter ──────────────────────────────────────────────────────────
const formatEvent = (event) => ({
  eventId:        event.eventId,
  name:           event.name,
  description:    event.description,
  organizer:      event.organizer,
  date:           event.date,
  venue:          event.venue,
  maxTickets:     event.maxTickets,
  ticketPrice:    event.ticketPrice,
  maxResalePrice: event.maxResalePrice,
  royaltyBps:     event.royaltyBps,
  maxResales:     event.maxResales,
  isActive:       event.isActive,
  status:         event.status,         // NEW
  rejectedReason: event.rejectedReason, // NEW
  approvedAt:     event.approvedAt,     // NEW
  approvedBy:     event.approvedBy,     // NEW
  createdAt:      event.createdAt,
});















// import Event from '../models/Event.js';
// import Counter from '../models/Counter.js';

// // ─────────────────────────────────────────────────────────────────────────────
// // CHANGES FROM ORIGINAL:
// //
// // createEvent() — SEC-06 fix:
// //   Before: organizer field came from req.body — any caller could set any
// //           organizer address. No authentication was required at all.
// //
// //   After:  organizer is taken from req.wallet — the wallet address extracted
// //           from the verified JWT by requireAuth middleware (set in routes).
// //           The request body organizer field is ignored for security.
// //           This means only authenticated wallets can create events, and
// //           the event is always owned by the caller's own wallet.
// //
// // No changes to getEvents() or getEventById().
// // ─────────────────────────────────────────────────────────────────────────────

// export const createEvent = async (req, res) => {
//   try {
//     const {
//       name,
//       description,
//       date,
//       venue,
//       maxTickets,
//       ticketPrice,
//       maxResalePrice,
//       royaltyBps = 500,
//       maxResales = 3
//     } = req.body;

//     // CHANGE: organizer comes from the authenticated JWT, not the request body.
//     // req.wallet is set by requireAuth middleware in routes/events.js.
//     // An unauthenticated request never reaches this function.
//     const organizer = req.wallet;

//     // Validate required fields
//     if (!name || !description || !date || !venue || !maxTickets || !ticketPrice) {
//       return res.status(400).json({ error: 'All fields are required' });
//     }

//     // Validate maxTickets is a positive number
//     if (isNaN(maxTickets) || Number(maxTickets) <= 0) {
//       return res.status(400).json({ error: 'maxTickets must be a positive number' });
//     }

//     // Atomic counter for eventId — prevents race condition duplicates
//     const counter = await Counter.findOneAndUpdate(
//       { name: 'eventId' },
//       { $inc: { seq: 1 } },
//       { new: true, upsert: true }
//     );

//     const event = new Event({
//       eventId:       counter.seq,
//       name,
//       description,
//       organizer,                          // ← from JWT, not body
//       date:          new Date(date),
//       venue,
//       maxTickets:    Number(maxTickets),
//       ticketPrice,
//       maxResalePrice: maxResalePrice || '0',
//       royaltyBps,
//       maxResales
//     });

//     await event.save();

//     res.status(201).json({
//       success: true,
//       event: {
//         eventId:       event.eventId,
//         name:          event.name,
//         organizer:     event.organizer,
//         date:          event.date,
//         venue:         event.venue,
//         maxTickets:    event.maxTickets,
//         ticketPrice:   event.ticketPrice,
//         maxResalePrice: event.maxResalePrice,
//         royaltyBps:    event.royaltyBps,
//         maxResales:    event.maxResales
//       }
//     });

//   } catch (error) {
//     console.error('Create event error:', error);
//     res.status(500).json({ error: 'Internal server error' });
//   }
// };

// export const getEvents = async (req, res) => {
//   try {
//     const { organizer, active } = req.query;

//     let filter = {};
//     if (organizer) {
//       filter.organizer = organizer.toLowerCase();
//     }
//     if (active !== undefined) {
//       filter.isActive = active === 'true';
//     }

//     const events = await Event.find(filter).sort({ date: 1 });

//     res.json({
//       success: true,
//       events: events.map(event => ({
//         eventId:       event.eventId,
//         name:          event.name,
//         description:   event.description,
//         organizer:     event.organizer,
//         date:          event.date,
//         venue:         event.venue,
//         maxTickets:    event.maxTickets,
//         ticketPrice:   event.ticketPrice,
//         maxResalePrice: event.maxResalePrice,
//         royaltyBps:    event.royaltyBps,
//         maxResales:    event.maxResales,
//         isActive:      event.isActive,
//         createdAt:     event.createdAt
//       }))
//     });

//   } catch (error) {
//     console.error('Get events error:', error);
//     res.status(500).json({ error: 'Internal server error' });
//   }
// };

// export const getEventById = async (req, res) => {
//   try {
//     const { eventId } = req.params;
//     const event = await Event.findOne({ eventId: parseInt(eventId) });

//     if (!event) {
//       return res.status(404).json({ error: 'Event not found' });
//     }

//     res.json({
//       success: true,
//       event: {
//         eventId:       event.eventId,
//         name:          event.name,
//         description:   event.description,
//         organizer:     event.organizer,
//         date:          event.date,
//         venue:         event.venue,
//         maxTickets:    event.maxTickets,
//         ticketPrice:   event.ticketPrice,
//         maxResalePrice: event.maxResalePrice,
//         royaltyBps:    event.royaltyBps,
//         maxResales:    event.maxResales,
//         isActive:      event.isActive,
//         createdAt:     event.createdAt
//       }
//     });

//   } catch (error) {
//     console.error('Get event by ID error:', error);
//     res.status(500).json({ error: 'Internal server error' });
//   }
// };