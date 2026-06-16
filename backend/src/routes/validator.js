/**
 * routes/validator.js
 *
 * All routes require authentication (any logged-in user can check if they're a validator).
 * On-chain authorization is verified inside each controller.
 */

import express from 'express';
import {
    getValidatorEvents,
    getValidatorEventTickets,
    getValidatorEventStats,
} from '../controllers/validator.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

// GET /api/validator/events — events where caller is an on-chain validator
router.get('/events', requireAuth, getValidatorEvents);

// GET /api/validator/events/:eventId/tickets — tickets for a specific event
router.get('/events/:eventId/tickets', requireAuth, getValidatorEventTickets);

// GET /api/validator/events/:eventId/stats — quick stats for the event
router.get('/events/:eventId/stats', requireAuth, getValidatorEventStats);

export default router;
