import express from 'express';
import rateLimit from 'express-rate-limit';
import { generateAuthChallenge, verifyAuthSignature, me } from '../controllers/auth.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const loginWindowMs = 15 * 60 * 1000;
const loginMax =
  process.env.NODE_ENV === 'production'
    ? Number(process.env.AUTH_LOGIN_RATE_LIMIT_MAX || 40)
    : Number(process.env.AUTH_LOGIN_RATE_LIMIT_MAX || 300);

/** Shared budget for challenge + verify only (not /me). */
const loginRateLimit = rateLimit({
  windowMs: loginWindowMs,
  max: loginMax,
  standardHeaders: true,
  legacyHeaders: true,
  message: { error: 'Too many auth requests' },
  skip: () => process.env.NODE_ENV === 'test',
});

const r = express.Router();

r.post('/challenge', loginRateLimit, generateAuthChallenge);
r.post('/verify', loginRateLimit, verifyAuthSignature);
r.get('/me', requireAuth, me);

export default r;




// import express from 'express';
// import { generateAuthChallenge, verifyAuthSignature } from '../controllers/auth.js';

// const router = express.Router();

// // Generate authentication challenge
// router.post('/challenge', generateAuthChallenge);

// // Verify signature and authenticate
// router.post('/verify', verifyAuthSignature);

// export default router;