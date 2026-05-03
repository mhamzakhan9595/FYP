import express from 'express';
import {
    getAllUsers,
    updateUserRole,
    blockUser,
    getAnalytics,
    getAllEventsAdmin,
} from '../controllers/admin.js';
import { approveEvent, rejectEvent, getPendingEvents } from '../controllers/events.js';
import { requireAdmin } from '../middleware/authMiddleware.js';

const router = express.Router();

// All admin routes require admin role
router.use(requireAdmin);

// ==================== USERS ====================
router.get('/users', getAllUsers);
router.patch('/users/:wallet/role', updateUserRole);
router.patch('/users/:wallet/block', blockUser);

// ==================== EVENTS ====================
router.get('/events', getAllEventsAdmin);
router.get('/events/pending', getPendingEvents);
router.patch('/events/:eventId/approve', approveEvent);
router.patch('/events/:eventId/reject', rejectEvent);

// ==================== ANALYTICS ====================
router.get('/analytics', getAnalytics);

export default router;