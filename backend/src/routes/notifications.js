import express from 'express';
import { listMyNotifications, markNotificationRead } from '../controllers/notifications.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = express.Router();
router.get('/', requireAuth, listMyNotifications);
router.patch('/:id/read', requireAuth, markNotificationRead);

export default router;
