import express from 'express';
import {
    getAllUsers,
    updateUserRole,
    blockUser,
    getAnalytics,
    getAllEventsAdmin,
    submitApplication,
    getMyApplication,
    getApplications,
    approveApplication,
    rejectApplication,
} from '../controllers/admin.js';
import { listSupportReportsAdmin, updateSupportReportStatusAdmin } from '../controllers/support.js';
import { approveEvent, rejectEvent, getPendingEvents } from '../controllers/events.js';
import { requireAdmin, requireAuth, requireSuperAdmin } from '../middleware/authMiddleware.js';

const router = express.Router();

// ==================== PUBLIC (authenticated users) ====================
router.post('/apply-organizer', requireAuth, submitApplication);
router.get('/my-application', requireAuth, getMyApplication);

// ==================== ADMIN ONLY ====================
router.use(requireAdmin);

// Users
router.get('/users', getAllUsers);
router.patch('/users/:wallet/role', requireSuperAdmin, updateUserRole); // Only super admin can change roles
router.patch('/users/:wallet/block', blockUser);

// Events
router.get('/events', getAllEventsAdmin);
router.get('/events/pending', getPendingEvents);
router.patch('/events/:eventId/approve', approveEvent);
router.patch('/events/:eventId/reject', rejectEvent);

// Applications
router.get('/applications', getApplications);
router.patch('/applications/:id/approve', approveApplication);
router.patch('/applications/:id/reject', rejectApplication);

// Analytics
router.get('/analytics', getAnalytics);

// Support / moderation inbox
router.get('/support-reports', listSupportReportsAdmin);
router.patch('/support-reports/:id/status', updateSupportReportStatusAdmin);

export default router;




// import express from 'express';
// import {
//     getAllUsers,
//     updateUserRole,
//     blockUser,
//     getAnalytics,
//     getAllEventsAdmin,
// } from '../controllers/admin.js';
// import { approveEvent, rejectEvent, getPendingEvents } from '../controllers/events.js';
// import { requireAdmin } from '../middleware/authMiddleware.js';

// const router = express.Router();

// // All admin routes require admin role
// router.use(requireAdmin);

// // ==================== USERS ====================
// router.get('/users', getAllUsers);
// router.patch('/users/:wallet/role', updateUserRole);
// router.patch('/users/:wallet/block', blockUser);

// // ==================== EVENTS ====================
// router.get('/events', getAllEventsAdmin);
// router.get('/events/pending', getPendingEvents);
// router.patch('/events/:eventId/approve', approveEvent);
// router.patch('/events/:eventId/reject', rejectEvent);

// // ==================== ANALYTICS ====================
// router.get('/analytics', getAnalytics);

// export default router;