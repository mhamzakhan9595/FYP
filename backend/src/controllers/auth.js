import { ethers } from 'ethers';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import AuthChallenge from '../models/AuthChallenge.js';
import User from '../models/User.js';

const ETH_ADDR = /^0x[a-fA-F0-9]{40}$/;
const DOMAIN = process.env.SIWE_DOMAIN || 'localhost:5173';
const CHAIN_ID = parseInt(process.env.CHAIN_ID || '31337', 10);

// FIX CR-9: SIWE-style message with domain + chainId binding
const buildMessage = (wallet, nonce) =>
    `${DOMAIN} wants you to sign in with your Ethereum account:\n\n${wallet}\n\nSign this message to authenticate with BlockPass.\n\nURI: https://${DOMAIN}\nVersion: 1\nChain ID: ${CHAIN_ID}\nNonce: ${nonce}\nIssued At: ${new Date().toISOString()}`;

export const generateAuthChallenge = async (req, res) => {
    try {
        const { walletAddress } = req.body;
        if (!walletAddress || !ETH_ADDR.test(walletAddress)) {
            return res.status(400).json({ error: 'Invalid wallet address' });
        }

        const nonce = crypto.randomBytes(16).toString('hex');
        const message = buildMessage(walletAddress, nonce);
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

        await AuthChallenge.findOneAndUpdate(
            { wallet: walletAddress.toLowerCase() },
            { challenge: message, nonce, expiresAt, createdAt: new Date() },
            { upsert: true, new: true }
        );

        res.json({ challenge: message, expiresAt: expiresAt.toISOString() });
    } catch (e) {
        console.error('challenge:', e);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const verifyAuthSignature = async (req, res) => {
    try {
        const { walletAddress, signature } = req.body;
        if (!walletAddress || !signature || !ETH_ADDR.test(walletAddress)) {
            return res.status(400).json({ error: 'walletAddress + signature required' });
        }

        const doc = await AuthChallenge.findOne({ wallet: walletAddress.toLowerCase() });
        if (!doc) return res.status(400).json({ error: 'No active challenge' });
        if (Date.now() > doc.expiresAt.getTime()) {
            await AuthChallenge.deleteOne({ _id: doc._id });
            return res.status(400).json({ error: 'Challenge expired' });
        }

        let recovered;
        try { recovered = ethers.verifyMessage(doc.challenge, signature); }
        catch { return res.status(401).json({ error: 'Bad signature' }); }

        if (recovered.toLowerCase() !== walletAddress.toLowerCase()) {
            return res.status(401).json({ error: 'Signature does not match' });
        }

        await AuthChallenge.deleteOne({ _id: doc._id });

        let user = await User.findOne({ wallet: walletAddress.toLowerCase() });
        if (!user) user = await User.create({ wallet: walletAddress.toLowerCase(), role: 'user' });
        if (user.isBlocked) return res.status(403).json({ error: 'Account blocked' });

        const token = jwt.sign(
            { wallet: user.wallet, role: user.role, type: 'auth' },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.json({ success: true, token, wallet: user.wallet, role: user.role, expiresIn: '24h' });
    } catch (e) {
        console.error('verify:', e);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// NEW: Live role refresh endpoint
export const me = async (req, res) => {
    res.json({ 
        wallet: req.wallet, 
        role: req.role, 
        isBlocked: req.user.isBlocked,
        isSuperAdmin: req.user.isSuperAdmin || false  // ← ADD THIS
    });
};






// // ─────────────────────────────────────────────────────────────────────────────
// // controllers/auth.js — UPDATED
// // Changes:
// //   • verifyAuthSignature: creates User record on first login, returns role in response
// //   • JWT now includes { wallet, role, type }
// //   • Blocked users are rejected during verify
// // ─────────────────────────────────────────────────────────────────────────────
// import { ethers }      from 'ethers';
// import jwt             from 'jsonwebtoken';
// import crypto          from 'crypto';
// import AuthChallenge   from '../models/AuthChallenge.js';
// import User            from '../models/User.js';

// export const generateAuthChallenge = async (req, res) => {
//   try {
//     const { walletAddress } = req.body;

//     if (!walletAddress) {
//       return res.status(400).json({ error: 'Wallet address is required' });
//     }

//     const challenge = crypto.randomBytes(32).toString('hex');
//     const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

//     await AuthChallenge.findOneAndUpdate(
//       { wallet: walletAddress.toLowerCase() },
//       { challenge, expiresAt, createdAt: new Date() },
//       { upsert: true, new: true }
//     );

//     res.json({
//       challenge,
//       message:   `Sign this message to authenticate: ${challenge}`,
//       expiresAt: expiresAt.toISOString(),
//     });
//   } catch (error) {
//     console.error('Auth challenge error:', error);
//     res.status(500).json({ error: 'Internal server error' });
//   }
// };

// export const verifyAuthSignature = async (req, res) => {
//   try {
//     const { walletAddress, signature } = req.body;

//     if (!walletAddress || !signature) {
//       return res.status(400).json({ error: 'Wallet address and signature are required' });
//     }

//     const challengeDoc = await AuthChallenge.findOne({
//       wallet: walletAddress.toLowerCase(),
//     });

//     if (!challengeDoc) {
//       return res.status(400).json({ error: 'No challenge found. Please request a new one.' });
//     }

//     if (new Date() > challengeDoc.expiresAt) {
//       await AuthChallenge.deleteOne({ wallet: walletAddress.toLowerCase() });
//       return res.status(400).json({ error: 'Challenge expired. Please request a new one.' });
//     }

//     // Verify signature
//     try {
//       const recovered = ethers.verifyMessage(challengeDoc.challenge, signature);
//       if (recovered.toLowerCase() !== walletAddress.toLowerCase()) {
//         return res.status(401).json({ error: 'Invalid signature. Address does not match.' });
//       }
//     } catch (sigError) {
//       console.error('Signature verification error:', sigError);
//       return res.status(401).json({ error: 'Signature verification failed' });
//     }

//     // Clean up used challenge
//     await AuthChallenge.deleteOne({ wallet: walletAddress.toLowerCase() });

//     // ── NEW: Get or create User record ────────────────────────────────────────
//     let user = await User.findOne({ wallet: walletAddress.toLowerCase() });

//     if (!user) {
//       // First login — create user with default role 'user'
//       user = await User.create({ wallet: walletAddress.toLowerCase(), role: 'user' });
//       console.log(`✅ New user registered: ${walletAddress}`);
//     }

//     if (user.isBlocked) {
//       return res.status(403).json({ error: 'Your account has been blocked. Contact support.' });
//     }
//     // ── END NEW ───────────────────────────────────────────────────────────────

//     // Generate JWT — now includes role
//     const token = jwt.sign(
//       {
//         wallet: walletAddress.toLowerCase(),
//         role:   user.role,    // 'user' | 'organizer' | 'admin'
//         type:   'auth',
//       },
//       process.env.JWT_SECRET,
//       { expiresIn: '24h' }
//     );

//     res.json({
//       success:   true,
//       token,
//       wallet:    walletAddress,
//       role:      user.role,   // NEW — frontend uses this to show role-specific UI
//       expiresIn: '24h',
//       message:   'Authentication successful',
//     });
//   } catch (error) {
//     console.error('Auth verification error:', error);
//     res.status(500).json({ error: 'Internal server error' });
//   }
// };














// // import { ethers } from 'ethers';
// // import jwt from 'jsonwebtoken';
// // import crypto from 'crypto';
// // import AuthChallenge from '../models/AuthChallenge.js';

// // export const generateAuthChallenge = async (req, res) => {
// //   try {
// //     const { walletAddress } = req.body;
    
// //     if (!walletAddress) {
// //       return res.status(400).json({ error: 'Wallet address is required' });
// //     }

// //     // Generate random challenge
// //     const challenge = crypto.randomBytes(32).toString('hex');
// //     const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes
    
// //     // Store challenge in MongoDB
// //     await AuthChallenge.findOneAndUpdate(
// //       { wallet: walletAddress.toLowerCase() },
// //       { 
// //         challenge,
// //         expiresAt,
// //         createdAt: new Date()
// //       },
// //       { upsert: true, new: true }
// //     );

// //     res.json({ 
// //       challenge,
// //       message: `Sign this message to authenticate: ${challenge}`,
// //       expiresAt: expiresAt.toISOString()
// //     });
// //   } catch (error) {
// //     console.error('Auth challenge error:', error);
// //     res.status(500).json({ error: 'Internal server error' });
// //   }
// // };

// // export const verifyAuthSignature = async (req, res) => {
// //   try {
// //     const { walletAddress, signature } = req.body;
    
// //     if (!walletAddress || !signature) {
// //       return res.status(400).json({ error: 'Wallet address and signature are required' });
// //     }

// //     // Get challenge from MongoDB
// //     const challengeDoc = await AuthChallenge.findOne({ 
// //       wallet: walletAddress.toLowerCase() 
// //     });
    
// //     if (!challengeDoc) {
// //       return res.status(400).json({ error: 'No challenge found. Please request a new one.' });
// //     }

// //     // Check if challenge expired
// //     if (new Date() > challengeDoc.expiresAt) {
// //       await AuthChallenge.deleteOne({ wallet: walletAddress.toLowerCase() });
// //       return res.status(400).json({ error: 'Challenge expired. Please request a new one.' });
// //     }

// //     // Verify signature
// //     try {
// //       const recovered = ethers.verifyMessage(challengeDoc.challenge, signature);
      
// //       if (recovered.toLowerCase() !== walletAddress.toLowerCase()) {
// //         return res.status(401).json({ error: 'Invalid signature. Address does not match.' });
// //       }
// //     } catch (sigError) {
// //       console.error('Signature verification error:', sigError);
// //       return res.status(401).json({ error: 'Signature verification failed' });
// //     }

// //     // Clean up used challenge
// //     await AuthChallenge.deleteOne({ wallet: walletAddress.toLowerCase() });

// //     // Generate real JWT token
// //     const token = jwt.sign(
// //       { 
// //         wallet: walletAddress.toLowerCase(),
// //         type: 'user'
// //       },
// //       process.env.JWT_SECRET,
// //       { expiresIn: '24h' }
// //     );
    
// //     res.json({ 
// //       success: true,
// //       token,
// //       wallet: walletAddress,
// //       expiresIn: '24h',
// //       message: 'Authentication successful'
// //     });
// //   } catch (error) {
// //     console.error('Auth verification error:', error);
// //     res.status(500).json({ error: 'Internal server error' });
// //   }
// // };

// // // Optional: Token verification endpoint
// // export const verifyToken = (req, res) => {
// //   try {
// //     const authHeader = req.headers.authorization;
// //     if (!authHeader || !authHeader.startsWith('Bearer ')) {
// //       return res.status(401).json({ error: 'No token provided' });
// //     }

// //     const token = authHeader.split(' ')[1];
// //     const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
// //     res.json({ 
// //       valid: true, 
// //       wallet: decoded.wallet,
// //       expiresAt: new Date(decoded.exp * 1000).toISOString()
// //     });
// //   } catch (error) {
// //     res.status(401).json({ error: 'Invalid or expired token' });
// //   }
// // };

