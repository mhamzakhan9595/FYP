import express from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  postRefundRequest,
  getMyRefunds,
  getEventRefundQueue,
  patchRefundPolicy,
  approveRefund,
  rejectRefund,
  recordPayout,
  payoutFailed,
  postBatchApprove,
  getRefundExport,
  markTicketCollectibleOnly,
} from '../controllers/refunds.js';

const router = express.Router();

router.post('/request', requireAuth, postRefundRequest);
router.get('/my', requireAuth, getMyRefunds);

router.get('/events/:eventId/queue', requireAuth, getEventRefundQueue);
router.patch('/events/:eventId/policy', requireAuth, patchRefundPolicy);
router.post('/events/:eventId/batch-approve', requireAuth, postBatchApprove);
router.get('/events/:eventId/export.csv', requireAuth, getRefundExport);

router.patch('/events/:eventId/records/:recordId/approve', requireAuth, approveRefund);
router.patch('/events/:eventId/records/:recordId/reject', requireAuth, rejectRefund);
router.patch('/events/:eventId/records/:recordId/payout', requireAuth, recordPayout);
router.patch('/events/:eventId/records/:recordId/payout-failed', requireAuth, payoutFailed);

router.patch('/events/:eventId/tickets/:tokenId/collectible-only', requireAuth, markTicketCollectibleOnly);

export default router;
