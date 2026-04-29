import express from 'express';
import { generateQR, verifyQR } from '../controllers/qr.js';

const router = express.Router();

router.get('/generate/:tokenId', generateQR);
router.post('/verify', verifyQR);

export default router;