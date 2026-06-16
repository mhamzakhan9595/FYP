import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { ethers } from 'ethers';
import { connectDB } from './config/db.js';
import authRoutes from './routes/auth.js';
import eventRoutes from './routes/events.js';
import ticketRoutes from './routes/tickets.js';
import qrRoutes from './routes/qr.js';
import marketplaceRoutes from './routes/marketplace.js';
import adminRoutes from './routes/admin.js';
import notificationRoutes from './routes/notifications.js';
import supportRoutes from './routes/support.js';
import refundRoutes from './routes/refunds.js';
import uploadRoutes from './routes/uploads.js';
import validatorRoutes from './routes/validator.js';
import { reconcileTicketBatch } from './services/reconcileFromChain.js';
import User from './models/User.js';
import blockchainListener from './services/blockchainListener.js';
import { requireAdmin } from './middleware/authMiddleware.js';
// ==================== HARD-FAIL VALIDATION ====================
const REQUIRED = [
    'BLOCKPASS_NFT_ADDRESS', 'MARKETPLACE_ADDRESS', 'RPC_URL',
    'MONGODB_URI', 'JWT_SECRET', 'VALIDATOR_PRIVATE_KEY', 'ADMIN_PRIVATE_KEY',
];

const validateEnv = async () => {
    const missing = REQUIRED.filter(k => !process.env[k]);
    if (missing.length) {
        console.error('❌ Missing required env vars:', missing);
        process.exit(1);
    }

    // FIX CR-2: Refuse common weak secrets
    const weak = ['secret', 'changeme', 'blockpass_jwt_secret', 'test'];
    if (weak.includes(process.env.JWT_SECRET.toLowerCase()) || process.env.JWT_SECRET.length < 32) {
        console.error('❌ JWT_SECRET is too weak. Use a >32 char random string.');
        process.exit(1);
    }

    const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
    const net = await provider.getNetwork();
    const [nftCode, mkCode] = await Promise.all([
        provider.getCode(process.env.BLOCKPASS_NFT_ADDRESS),
        provider.getCode(process.env.MARKETPLACE_ADDRESS),
    ]);

    if (nftCode === '0x') throw new Error('NFT contract not deployed');
    if (mkCode === '0x') throw new Error('Marketplace not deployed');

    console.log(`✅ Connected to chain ${net.chainId}, contracts verified.`);
};

const app = express();
const PORT = process.env.PORT || 3001;

import recoveryService from './services/recoveryService.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.join(__dirname, '../uploads/event-covers');

const start = async () => {
    await validateEnv();
    await connectDB(process.env.MONGODB_URI);

    // ==================== RECOVERY CHECK ====================
    const resetInfo = await recoveryService.detectReset();
    
    if (resetInfo.reset) {
        console.log('\n🚨 BLOCKCHAIN RESET DETECTED!');
        console.log(`   Chain block: ${resetInfo.currentBlock}`);
        console.log(`   Cursor was: ${resetInfo.storedBlock}`);
        await recoveryService.performRecovery(true);
    }
    
    // ==================== CONSISTENCY CHECK ====================
    const consistency = await recoveryService.validateConsistency();
    
  if (!consistency.consistent) {
    console.log('   → Running targeted sync to fix mismatches...');
    
    // Only sync what's actually missing
    const onChain = await recoveryService.getOnChainStats();
    const db = await recoveryService.getDBStats();
    
    if (onChain && onChain.eventCount > db.events) {
        console.log(`   Events missing in DB (${onChain.eventCount - db.events}), syncing...`);
        await recoveryService.syncEventsFromChain();
    }
    
    // Token count will be fixed by listener catch-up
    if (onChain && onChain.totalMinted !== db.tickets) {
        console.log(`   ⚠️ Token mismatch (${onChain.totalMinted} vs ${db.tickets}) - listener will fix on catch-up`);
    }
}

    // ==================== SEED ADMIN ====================
    if (process.env.ADMIN_WALLET) {
        const w = process.env.ADMIN_WALLET.toLowerCase();
        const ethAddrRegex = /^0x[a-f0-9]{40}$/;
        if (!ethAddrRegex.test(w)) {
            console.warn('⚠️ ADMIN_WALLET malformed, skipping seed.');
        } else {
            const ex = await User.findOne({ wallet: w });
            if (!ex) {
                await User.create({ wallet: w, role: 'admin', isSuperAdmin: true });
                console.log('👑 Super Admin created:', w);
            } else {
                if (ex.role !== 'admin') await User.updateOne({ wallet: w }, { role: 'admin' });
                if (!ex.isSuperAdmin) await User.updateOne({ wallet: w }, { isSuperAdmin: true });
                console.log('✅ Admin verified:', w);
            }
        }
    }

    await blockchainListener.initialize();
    // ... rest of startup (keep everything after this line exactly as-is)

   app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    // Add these for security headers
    hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
    xFrameOptions: { action: 'deny' },
    xContentTypeOptions: true,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}));

    const allowed = (process.env.FRONTEND_URL || 'http://localhost:5173').split(',');
    app.use(cors({
        origin: (origin, cb) => {
            if (!origin || allowed.includes(origin)) return cb(null, true);
            return cb(new Error('CORS blocked'));
        },
        credentials: true,
    }));

    app.use(express.json({ limit: '10kb' }));
    app.use('/api/uploads/event-covers', express.static(UPLOADS_DIR, {
        maxAge: '7d',
        setHeaders: (res) => {
            res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        },
    }));
// Add rate limit headers explicitly
const rl = (windowMs, max, msg) => rateLimit({
    windowMs, max, standardHeaders: true, legacyHeaders: true,  // Enable both
    message: { error: msg },
    skip: () => process.env.NODE_ENV === 'test',
});
    // const rl = (windowMs, max, msg) => rateLimit({
    //     windowMs, max, standardHeaders: true, legacyHeaders: false,
    //     message: { error: msg },
    //     skip: () => process.env.NODE_ENV === 'test',
    // });

    // Auth: do not rate-limit /auth/me (session refresh) together with login — that caused
    // false 429s in dev. Login limits are applied on challenge/verify in routes/auth.js.
    app.use('/api/auth', authRoutes);
    app.use('/api/admin', rl(60 * 1000, 200, 'Too many admin requests'), adminRoutes);
    app.use('/api/events', rl(60 * 1000, 100, 'Too many requests'), eventRoutes);
    app.use('/api/tickets', rl(60 * 1000, 100, 'Too many requests'), ticketRoutes);
    app.use('/api/marketplace', rl(60 * 1000, 100, 'Too many requests'), marketplaceRoutes);
    app.use('/api/notifications', rl(60 * 1000, 120, 'Too many requests'), notificationRoutes);
    app.use('/api/support', rl(60 * 1000, 30, 'Too many requests'), supportRoutes);
    app.use('/api/refunds', rl(60 * 1000, 120, 'Too many refund requests'), refundRoutes);
    app.use('/api/uploads', rl(60 * 1000, 20, 'Too many upload requests'), uploadRoutes);
    app.use('/api/qr', rl(60 * 1000, 30, 'Too many QR requests'), qrRoutes);
    app.use('/api/validator', rl(60 * 1000, 60, 'Too many validator requests'), validatorRoutes);

    app.get('/api/health', (_req, res) => res.json({ status: 'OK', timestamp: new Date().toISOString() }));

// ==================== SYSTEM DEBUG ENDPOINTS ====================

// Health + recovery info
// Health report - admin only (contains sensitive system info)
app.get('/api/system/health-report', requireAdmin, async (_req, res) => {
    try {
        const reset = await recoveryService.detectReset();
        const contracts = await recoveryService.areContractsDeployed();
        const onChain = await recoveryService.getOnChainStats();
        const db = await recoveryService.getDBStats();
        res.json({ success: true, reset, contracts, onChain, db });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Manual event sync - admin only
app.post('/api/system/sync-events', requireAdmin, async (_req, res) => {
    try {
        await recoveryService.syncEventsFromChain();
        res.json({ success: true, message: 'Events synced from blockchain' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/system/reconcile-tickets', requireAdmin, async (req, res) => {
    try {
        const tokenIds = req.body?.tokenIds;
        if (!Array.isArray(tokenIds) || tokenIds.length === 0) {
            return res.status(400).json({ error: 'tokenIds array required' });
        }
        const results = await reconcileTicketBatch(tokenIds, 100);
        res.json({ success: true, results });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

    app.use('*', (_req, res) => res.status(404).json({ error: 'Route not found' }));
    app.use((err, _req, res, _next) => {
        console.error('Unhandled:', err);
        res.status(err.status || 500).json({ error: err.publicMessage || 'Internal server error' });
    });
// Add this before the app.listen section
if (process.env.NODE_ENV === 'test') {
    // For tests, allow simpler auth
    app.use('/api/auth/verify', (req, res, next) => {
        // In test mode, accept a special test token
        if (req.body.signature === 'test-signature') {
            return res.json({
                success: true,
                token: 'test-jwt-token',
                wallet: req.body.walletAddress,
                role: 'organizer',
                expiresIn: '24h'
            });
        }
        next();
    });
}
    const server = app.listen(PORT, () => console.log(`🚀 Backend on :${PORT}`));

    const shutdown = (sig) => {
        console.log(`\n${sig} received`);
        server.close(() => process.exit(0));
        setTimeout(() => process.exit(1), 10_000);
    };
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
};

if (process.env.NODE_ENV !== 'test') {
    start().catch(e => { console.error('Startup failed:', e); process.exit(1); });
}

export default app;

