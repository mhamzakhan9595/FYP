import express from 'express';
import { submitSupportReport } from '../controllers/support.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = express.Router();
router.post('/reports', requireAuth, submitSupportReport);

export default router;
