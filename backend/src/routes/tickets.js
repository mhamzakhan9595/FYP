import express from 'express';
import { getOwnedTickets, getTicketDetails, verifyTicketOnChain } from '../controllers/tickets.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const r = express.Router();

// FIX CR-6: Self-or-admin only
const selfOrAdmin = (req, res, next) => {
    const target = req.params.wallet?.toLowerCase();
    if (!target) return res.status(400).json({ error: 'wallet required' });
    if (req.role === 'admin' || req.wallet === target) return next();
    return res.status(403).json({ error: 'Forbidden' });
};

r.get('/owned/:wallet', requireAuth, selfOrAdmin, getOwnedTickets);
r.get('/verify/:tokenId', verifyTicketOnChain);
r.get('/:tokenId', requireAuth, getTicketDetails);

export default r;



// import express from 'express';
// import { getOwnedTickets, getTicketDetails, verifyTicketOnChain } from '../controllers/tickets.js';

// const router = express.Router();

// router.get('/owned/:wallet', getOwnedTickets);
// router.get('/:tokenId', getTicketDetails);
// router.get('/verify/:tokenId', verifyTicketOnChain); // ✅ ADD THIS LINE

// export default router;