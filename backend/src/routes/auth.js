import express from 'express';
import { generateAuthChallenge, verifyAuthSignature, me } from '../controllers/auth.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const r = express.Router();

r.post('/challenge', generateAuthChallenge);
r.post('/verify', verifyAuthSignature);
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