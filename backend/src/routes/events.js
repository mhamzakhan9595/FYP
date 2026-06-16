// routes/events.js — UPDATED
// createEvent now requires organizer or admin role.
// Added: approve, reject, pending routes (admin only).
import express from 'express';
import {
  createEvent,
  getEvents,
  getEventById,
  approveEvent,
  rejectEvent,
  getPendingEvents,
  updateOnChainTxHash,
  getEventOps,
  getEventBroadcasts,
  postEventBroadcast,
  getEventMarketplaceEscrow,
  getOrganizerAnalytics,
  addEventValidator,
  removeEventValidator,
} from '../controllers/events.js';
import { requireAuth, requireOrganizer, requireAdmin } from '../middleware/authMiddleware.js';

const router = express.Router();

// Organizer Analytics (must be before /:eventId routes)
router.get('/organizer/analytics', requireOrganizer, getOrganizerAnalytics);

// Public — browse approved events
router.get('/list',        getEvents);
router.get('/:eventId/ops',       requireAuth, getEventOps);
router.get('/:eventId/messages',  getEventBroadcasts);
router.post('/:eventId/messages', requireAuth, postEventBroadcast);
router.get('/:eventId/marketplace-escrow', getEventMarketplaceEscrow);
router.get('/:eventId',    getEventById);

// Organizer+ — create events
router.post('/create',     requireOrganizer, createEvent);
// Update on-chain tx hash (organizer only)
router.patch('/:eventId/onchain-tx', requireAuth, updateOnChainTxHash);
// Validator management (organizer/admin only)
router.post('/:eventId/validators', requireAuth, addEventValidator);
router.delete('/:eventId/validators/:address', requireAuth, removeEventValidator);
// Admin only — approval workflow
router.get('/admin/pending',          requireAdmin, getPendingEvents);
router.patch('/:eventId/approve',     requireAdmin, approveEvent);
router.patch('/:eventId/reject',      requireAdmin, rejectEvent);

export default router;








// import express from 'express';
// import { createEvent, getEvents, getEventById } from '../controllers/events.js';
// import { requireAuth } from '../middleware/authMiddleware.js';

// // ─────────────────────────────────────────────────────────────────────────────
// // CHANGE: Added requireAuth to POST /create
// //
// // Before: any HTTP request (no token needed) could create an event.
// // After:  caller must have a valid JWT — obtained by signing a wallet challenge.
// //         requireAuth middleware verifies the token and sets req.wallet,
// //         which the createEvent controller then uses as the organizer address.
// //
// // GET routes remain public — anyone can browse events without logging in.
// // ─────────────────────────────────────────────────────────────────────────────

// const router = express.Router();

// // Protected — must be authenticated wallet
// router.post('/create', requireAuth, createEvent);

// // Public — no auth needed to browse events
// router.get('/list', getEvents);
// router.get('/:eventId', getEventById);

// export default router;