import express from 'express';
import { getOwnedTickets, getTicketDetails, verifyTicketOnChain } from '../controllers/tickets.js';

const router = express.Router();

router.get('/owned/:wallet', getOwnedTickets);
router.get('/:tokenId', getTicketDetails);
router.get('/verify/:tokenId', verifyTicketOnChain); // ✅ ADD THIS LINE

export default router;