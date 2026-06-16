import express from 'express';
import { generateQR, verifyQR } from '../controllers/qr.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';

const r = express.Router();

// FIX CR-3: Both routes are authenticated
// verifyQR: any authenticated user can call (validator on-chain check is done in the contract via markTicketUsed)
r.get('/generate/:tokenId', requireAuth, generateQR);
r.post('/verify', requireAuth, verifyQR);

export default r;



// import express from 'express';
// import { generateQR, verifyQR } from '../controllers/qr.js';

// const router = express.Router();

// router.get('/generate/:tokenId', generateQR);
// router.post('/verify', verifyQR);

// export default router;