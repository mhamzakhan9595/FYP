import express from 'express';
import { generateAuthChallenge, verifyAuthSignature } from '../controllers/auth.js';

const router = express.Router();

// Generate authentication challenge
router.post('/challenge', generateAuthChallenge);

// Verify signature and authenticate
router.post('/verify', verifyAuthSignature);

export default router;