import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const ETH_ADDR = /^0x[a-fA-F0-9]{40}$/;

async function _authenticate(req, res) {
    const h = req.headers.authorization;
    if (!h?.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Authentication required' });
        return null;
    }

    let decoded;
    try { decoded = jwt.verify(h.slice(7), process.env.JWT_SECRET); }
    catch { res.status(401).json({ error: 'Invalid or expired token' }); return null; }

    if (!decoded.wallet || !ETH_ADDR.test(decoded.wallet)) {
        res.status(401).json({ error: 'Malformed token' });
        return null;
    }

    const user = await User.findOne({ wallet: decoded.wallet.toLowerCase() });
    if (!user) { res.status(401).json({ error: 'User not found' }); return null; }
    if (user.isBlocked) { res.status(403).json({ error: 'Account blocked' }); return null; }

    return user;
}

export const requireAuth = async (req, res, next) => {
    try {
        const user = await _authenticate(req, res);
        if (!user) return;
        req.wallet = user.wallet;
        req.role = user.role;
        req.user = user;  // ← THIS MUST BE HERE
        next();
    } catch (e) {
        console.error('requireAuth error:', e);
        res.status(500).json({ error: 'Auth error' });
    }
};

export const requireRole = (...allowed) => async (req, res, next) => {
    try {
        const user = await _authenticate(req, res);
        if (!user) return;
        if (!allowed.includes(user.role)) {
            return res.status(403).json({ error: `Requires role: ${allowed.join('|')}` });
        }
        req.wallet = user.wallet;
        req.role = user.role;
        req.user = user;
        next();
    } catch (e) {
        console.error('requireRole error:', e);
        res.status(500).json({ error: 'Auth error' });
    }
};

export const requireAdmin = requireRole('admin');
// Super Admin - only the deployer/super admin
export const requireSuperAdmin = async (req, res, next) => {
  try {
    const user = await _authenticate(req, res);
    if (!user) return;
    if (!user.isSuperAdmin) {
      return res.status(403).json({ error: 'Requires Super Admin privileges' });
    }
    req.wallet = user.wallet;
    req.role = user.role;
    req.user = user;
    next();
  } catch (e) {
    console.error('requireSuperAdmin error:', e);
    res.status(500).json({ error: 'Auth error' });
  }
};
export const requireOrganizer = requireRole('organizer', 'admin');
export const requireUser = requireRole('user', 'organizer', 'admin');

export const optionalAuth = async (req, _res, next) => {
    try {
        const h = req.headers.authorization;
        if (!h?.startsWith('Bearer ')) return next();
        const decoded = jwt.verify(h.slice(7), process.env.JWT_SECRET);
        const user = await User.findOne({ wallet: decoded.wallet?.toLowerCase() });
        if (user && !user.isBlocked) {
            req.wallet = user.wallet;
            req.role = user.role;
            req.user = user;
        }
    } catch { /* ignore */ }
    next();
};

