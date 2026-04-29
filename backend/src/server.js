// server.js — UPDATED
// Changes: added adminRoutes, increased auth limit to 20 for dev, seed first admin from .env
import dotenv from 'dotenv';
dotenv.config();

import { connectDB }       from './config/db.js';
import { ethers }          from 'ethers';
import express             from 'express';
import cors                from 'cors';
import helmet              from 'helmet';
import rateLimit           from 'express-rate-limit';

import authRoutes          from './routes/auth.js';
import eventRoutes         from './routes/events.js';
import ticketRoutes        from './routes/tickets.js';
import qrRoutes            from './routes/qr.js';
import marketplaceRoutes   from './routes/marketplace.js';
import adminRoutes         from './routes/admin.js';        // NEW

import User                from './models/User.js';         // NEW
import blockchainListener  from './services/blockchainListener.js';

// ── Environment validation ─────────────────────────────────────────────────────
const validateEnvironment = async () => {
  const required = [
    'BLOCKPASS_NFT_ADDRESS', 'MARKETPLACE_ADDRESS',
    'RPC_URL', 'MONGODB_URI', 'JWT_SECRET', 'VALIDATOR_PRIVATE_KEY',
  ];
  const missing = required.filter(k => !process.env[k]);
  if (missing.length > 0) {
    console.error('❌ CRITICAL: Missing environment variables:', missing);
    process.exit(1);
  }

  try {
    const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
    const network  = await provider.getNetwork();
    console.log(`✅ Connected to network: ${network.name} (${network.chainId})`);
    const [nftCode, mktCode] = await Promise.all([
      provider.getCode(process.env.BLOCKPASS_NFT_ADDRESS),
      provider.getCode(process.env.MARKETPLACE_ADDRESS),
    ]);
    if (nftCode === '0x')  throw new Error('NFT contract not deployed');
    if (mktCode === '0x')  throw new Error('Marketplace contract not deployed');
    console.log('✅ Contracts verified');
  } catch (err) {
    console.error('❌ BLOCKCHAIN VALIDATION FAILED:', err.message);
    process.exit(1);
  }
};

await validateEnvironment();

// ── Database + blockchain startup ─────────────────────────────────────────────
try {
  await connectDB(process.env.MONGODB_URI || 'mongodb://localhost:27017/blockpass');

  // ── NEW: Seed the first admin from .env ADMIN_WALLET ─────────────────────
  // Set ADMIN_WALLET=0xYourWallet in backend/.env to auto-promote on startup.
  // This runs every startup but only updates if the wallet exists and is not admin.
  if (process.env.ADMIN_WALLET) {
    const adminWallet = process.env.ADMIN_WALLET.toLowerCase();
    const existing    = await User.findOne({ wallet: adminWallet });
    if (!existing) {
      await User.create({ wallet: adminWallet, role: 'admin' });
      console.log(`✅ Admin user seeded: ${adminWallet}`);
    } else if (existing.role !== 'admin') {
      await User.updateOne({ wallet: adminWallet }, { role: 'admin' });
      console.log(`✅ Admin role granted to: ${adminWallet}`);
    }
  }
  // ── END NEW ───────────────────────────────────────────────────────────────

  await blockchainListener.initialize();
  console.log('✅ Blockchain event listener started');
} catch (error) {
  console.error('❌ APPLICATION STARTUP FAILED:', error.message);
  process.exit(1);
}

// ── Express setup ─────────────────────────────────────────────────────────────
const app  = express();
const PORT = process.env.PORT || 3001;

app.use(helmet());

const ALLOWED_ORIGIN = process.env.FRONTEND_URL || 'http://localhost:5173';
app.use(cors({
  origin:         ALLOWED_ORIGIN,
  methods:        ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(express.json({ limit: '10kb' }));

// ── Rate limiters ──────────────────────────────────────────────────────────────
const authLimiter = rateLimit({
  windowMs:        15 * 60 * 1000,
  max:             20,   // increased from 10 — allows test suites to run
  message:         { error: 'Too many auth requests. Please wait 15 minutes.' },
  standardHeaders: true,
  legacyHeaders:   false,
});

const adminLimiter = rateLimit({
  windowMs:        60 * 1000,
  max:             200,  // admin does lots of API calls
  standardHeaders: true,
  legacyHeaders:   false,
});

const qrLimiter = rateLimit({
  windowMs:        60 * 1000,
  max:             30,
  message:         { error: 'Too many QR requests. Please slow down.' },
  standardHeaders: true,
  legacyHeaders:   false,
});

const generalLimiter = rateLimit({
  windowMs:        60 * 1000,
  max:             100,
  message:         { error: 'Too many requests. Please slow down.' },
  standardHeaders: true,
  legacyHeaders:   false,
});

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/auth',        authLimiter,    authRoutes);
app.use('/api/admin',       adminLimiter,   adminRoutes);   // NEW
app.use('/api/events',      generalLimiter, eventRoutes);
app.use('/api/tickets',     generalLimiter, ticketRoutes);
app.use('/api/marketplace', generalLimiter, marketplaceRoutes);
app.use('/api/qr',          qrLimiter,      qrRoutes);

app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK', message: 'BlockPass Backend is running',
    timestamp: new Date().toISOString(),
    contracts: {
      nft:         process.env.BLOCKPASS_NFT_ADDRESS,
      marketplace: process.env.MARKETPLACE_ADDRESS,
    },
  });
});

app.use('*', (req, res) => res.status(404).json({ error: 'Route not found' }));
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

const server = app.listen(PORT, () => {
  console.log(`\n🚀 BlockPass Backend running on port ${PORT}`);
  console.log(`🌐 CORS: ${ALLOWED_ORIGIN}`);
});

const shutdown = (signal) => {
  console.log(`\n${signal} — shutting down...`);
  server.close(() => { console.log('✅ Server closed'); process.exit(0); });
  setTimeout(() => process.exit(1), 10000);
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));



















// import dotenv from 'dotenv';
// dotenv.config();

// import { connectDB } from './config/db.js';
// import { ethers } from 'ethers';
// import express from 'express';
// import cors from 'cors';
// import helmet from 'helmet';
// import rateLimit from 'express-rate-limit';

// // Import routes
// import authRoutes from './routes/auth.js';
// import eventRoutes from './routes/events.js';
// import ticketRoutes from './routes/tickets.js';
// import qrRoutes from './routes/qr.js';
// import marketplaceRoutes from './routes/marketplace.js';

// import blockchainListener from './services/blockchainListener.js';

// // ─────────────────────────────────────────────────────────────────────────────
// // CHANGES FROM ORIGINAL:
// //
// // 1. Added helmet()
// //    WHY: Sets ~15 HTTP security headers automatically.
// //    Prevents clickjacking, MIME sniffing, disables X-Powered-By (hides Express),
// //    adds basic XSS protection headers. One line, big security win.
// //
// // 2. Added rate limiters (3 different limits for different routes)
// //    WHY: Without rate limiting, anyone can:
// //      - Flood /api/auth/challenge to fill MongoDB with junk documents
// //      - Brute-force HMAC by spamming /api/qr/verify
// //      - Cause RPC rate limits by hammering blockchain read endpoints
// //    Each route type gets a different limit appropriate to its use case.
// //
// // 3. Tightened CORS policy
// //    WHY: app.use(cors()) with no config allows ALL origins.
// //    We now only allow the frontend origin. Other origins get blocked.
// //    FRONTEND_URL defaults to localhost:5173 for local Hardhat development.
// //
// // 4. Added request size limit to express.json()
// //    WHY: Without a limit, someone could send a 500MB JSON body and crash
// //    the process. 10kb is plenty for any legitimate API request here.
// //
// // 5. Added graceful shutdown handler (SIGTERM/SIGINT)
// //    WHY: When the process is killed (Ctrl+C or server restart), in-flight
// //    requests should finish before the server closes. Without this, active
// //    requests get cut off mid-response.
// //
// // 6. Moved app.listen() result to a variable (server)
// //    WHY: Required for graceful shutdown — we need the server reference
// //    to call server.close().
// // ─────────────────────────────────────────────────────────────────────────────

// // ── Environment validation ────────────────────────────────────────────────────
// const validateEnvironment = async () => {
//   const required = [
//     'BLOCKPASS_NFT_ADDRESS',
//     'MARKETPLACE_ADDRESS',
//     'RPC_URL',
//     'MONGODB_URI',
//     'JWT_SECRET',
//     'VALIDATOR_PRIVATE_KEY',  // NEW: required for on-chain ticket marking
//   ];

//   const missing = required.filter(key => !process.env[key]);
//   if (missing.length > 0) {
//     console.error('❌ CRITICAL: Missing environment variables:', missing);
//     process.exit(1);
//   }

//   const isValidAddress = (addr) => /^0x[a-fA-F0-9]{40}$/.test(addr);
//   if (!isValidAddress(process.env.BLOCKPASS_NFT_ADDRESS)) {
//     console.error('❌ INVALID BLOCKPASS_NFT_ADDRESS');
//     process.exit(1);
//   }
//   if (!isValidAddress(process.env.MARKETPLACE_ADDRESS)) {
//     console.error('❌ INVALID MARKETPLACE_ADDRESS');
//     process.exit(1);
//   }

//   try {
//     const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
//     const network  = await provider.getNetwork();
//     console.log(`✅ Connected to network: ${network.name} (${network.chainId})`);

//     const [nftCode, marketplaceCode] = await Promise.all([
//       provider.getCode(process.env.BLOCKPASS_NFT_ADDRESS),
//       provider.getCode(process.env.MARKETPLACE_ADDRESS)
//     ]);

//     if (nftCode === '0x')         throw new Error('NFT contract not deployed at address');
//     if (marketplaceCode === '0x') throw new Error('Marketplace contract not deployed at address');

//     console.log('✅ Contracts deployed and accessible');
//   } catch (error) {
//     console.error('❌ BLOCKCHAIN VALIDATION FAILED:', error.message);
//     process.exit(1);
//   }

//   console.log('✅ Environment validation passed');
// };

// await validateEnvironment();

// // ── Database + blockchain startup ─────────────────────────────────────────────
// try {
//   await connectDB(process.env.MONGODB_URI || 'mongodb://localhost:27017/blockpass');

//   const provider    = new ethers.JsonRpcProvider(process.env.RPC_URL);
//   const network     = await provider.getNetwork();
//   console.log(`✅ Connected to blockchain: ${network.name} (${network.chainId})`);

//   const nftContract = new ethers.Contract(
//     process.env.BLOCKPASS_NFT_ADDRESS,
//     ["function name() view returns (string)"],
//     provider
//   );
//   const name = await nftContract.name();
//   console.log(`✅ NFT Contract accessible: ${name}`);

//   await blockchainListener.initialize();
//   console.log('✅ Blockchain event listener started');

// } catch (error) {
//   console.error('❌ APPLICATION STARTUP FAILED:', error.message);
//   process.exit(1);
// }

// // ── Express app setup ─────────────────────────────────────────────────────────
// const app  = express();
// const PORT = process.env.PORT || 3001;

// // ── Security headers (helmet) ─────────────────────────────────────────────────
// // NEW: Adds Content-Security-Policy, X-Frame-Options, X-Content-Type-Options,
// // Strict-Transport-Security, and more — all in one line.
// app.use(helmet());

// // ── CORS ──────────────────────────────────────────────────────────────────────
// // CHANGE: Was cors() with no config = allow all origins.
// // Now restricted to the frontend URL only.
// const ALLOWED_ORIGIN = process.env.FRONTEND_URL || 'http://localhost:5173';
// app.use(cors({
//   origin: ALLOWED_ORIGIN,
//   methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
//   allowedHeaders: ['Content-Type', 'Authorization'],
// }));

// // ── Body parsing ──────────────────────────────────────────────────────────────
// // CHANGE: Added 10kb size limit to prevent oversized payload attacks
// app.use(express.json({ limit: '10kb' }));

// // ── Rate limiters ─────────────────────────────────────────────────────────────

// // Auth routes — strictest limit
// // 10 requests per 15 minutes per IP
// // WHY: Auth challenge creates a MongoDB document each call.
// // Unlimited calls = MongoDB spam attack.
// const authLimiter = rateLimit({
//   windowMs:        15 * 60 * 1000, // 15 minutes
//   max:             10,
//   message:         { error: 'Too many auth requests. Please wait 15 minutes.' },
//   standardHeaders: true,
//   legacyHeaders:   false,
// });

// // QR verify — tight limit
// // 30 requests per minute per IP
// // WHY: Each call hits MongoDB + blockchain RPC.
// // Unlimited = RPC rate limit exhaustion + brute-force HMAC attempt.
// const qrLimiter = rateLimit({
//   windowMs:        60 * 1000, // 1 minute
//   max:             30,
//   message:         { error: 'Too many QR verification requests. Please slow down.' },
//   standardHeaders: true,
//   legacyHeaders:   false,
// });

// // General API — relaxed limit
// // 100 requests per minute per IP
// // WHY: Covers browsing events, checking tickets, marketplace listings.
// // Prevents scraping and accidental DoS from poorly written frontends.
// const generalLimiter = rateLimit({
//   windowMs:        60 * 1000, // 1 minute
//   max:             100,
//   message:         { error: 'Too many requests. Please slow down.' },
//   standardHeaders: true,
//   legacyHeaders:   false,
// });

// // ── Routes ────────────────────────────────────────────────────────────────────
// app.use('/api/auth',        authLimiter,    authRoutes);
// app.use('/api/qr',          qrLimiter,      qrRoutes);
// app.use('/api/events',      generalLimiter, eventRoutes);
// app.use('/api/tickets',     generalLimiter, ticketRoutes);
// app.use('/api/marketplace', generalLimiter, marketplaceRoutes);

// // ── Health check ──────────────────────────────────────────────────────────────
// app.get('/api/health', (req, res) => {
//   res.json({
//     status:    'OK',
//     message:   'BlockPass Backend is running',
//     timestamp: new Date().toISOString(),
//     contracts: {
//       nft:         process.env.BLOCKPASS_NFT_ADDRESS,
//       marketplace: process.env.MARKETPLACE_ADDRESS
//     }
//   });
// });

// // ── 404 handler ───────────────────────────────────────────────────────────────
// app.use('*', (req, res) => {
//   res.status(404).json({ error: 'Route not found' });
// });

// // ── Global error handler ──────────────────────────────────────────────────────
// app.use((err, req, res, next) => {
//   console.error('Unhandled error:', err);
//   res.status(500).json({ error: 'Internal server error' });
// });

// // ── Start server ──────────────────────────────────────────────────────────────
// // CHANGE: stored in `server` variable for graceful shutdown
// const server = app.listen(PORT, () => {
//   console.log(`\n🚀 BlockPass Backend running on port ${PORT}`);
//   console.log(`📊 Environment  : ${process.env.NODE_ENV || 'development'}`);
//   console.log(`🔗 RPC URL      : ${process.env.RPC_URL}`);
//   console.log(`🌐 CORS origin  : ${ALLOWED_ORIGIN}`);
// });

// // ── Graceful shutdown ─────────────────────────────────────────────────────────
// // NEW: When the process receives SIGTERM (server restart) or SIGINT (Ctrl+C),
// // finish in-flight requests before closing. Without this, active requests
// // get cut off mid-response, which can corrupt database writes.
// const shutdown = (signal) => {
//   console.log(`\n${signal} received — shutting down gracefully...`);
//   server.close(() => {
//     console.log('✅ HTTP server closed');
//     process.exit(0);
//   });

//   // Force exit after 10 seconds if something hangs
//   setTimeout(() => {
//     console.error('❌ Forced shutdown after timeout');
//     process.exit(1);
//   }, 10000);
// };

// process.on('SIGTERM', () => shutdown('SIGTERM'));
// process.on('SIGINT',  () => shutdown('SIGINT'));