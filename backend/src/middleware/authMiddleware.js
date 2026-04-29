// ─────────────────────────────────────────────────────────────────────────────
// authMiddleware.js — UPDATED
// Added: requireRole(), requireAdmin, requireOrganizer helpers.
// Updated: requireAuth now also attaches req.role from JWT.
// Added: live DB role verification so a role change takes effect immediately
//        without needing the user to re-login.
// ─────────────────────────────────────────────────────────────────────────────
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

// ── requireAuth — verify JWT, attach wallet + role to req ────────────────────
export const requireAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const token   = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Live DB check: confirm user still exists and is not blocked
    // This ensures an admin-blocked user is rejected immediately,
    // even if their JWT hasn't expired yet.
    const user = await User.findOne({ wallet: decoded.wallet });
    if (!user) {
      return res.status(401).json({ error: 'User not found. Please re-authenticate.' });
    }
    if (user.isBlocked) {
      return res.status(403).json({ error: 'Your account has been blocked. Contact support.' });
    }

    req.wallet = decoded.wallet;
    req.role   = user.role;  // always use DB role (not JWT role — may be stale)
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

// ── optionalAuth — attach user if token present, continue either way ─────────
export const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token   = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user    = await User.findOne({ wallet: decoded.wallet });
      if (user && !user.isBlocked) {
        req.wallet = decoded.wallet;
        req.role   = user.role;
      }
    }
  } catch (_) {
    // Token invalid but not required — proceed without auth
  }
  next();
};

// ── requireRole — factory for role-gated middleware ──────────────────────────
// Usage: router.post('/create', requireRole('organizer','admin'), handler)
export const requireRole = (...allowedRoles) => {
  return async (req, res, next) => {
    // First run requireAuth to verify token and attach req.role
    await new Promise((resolve, reject) => {
      requireAuth(req, res, (err) => {
        if (err) reject(err); else resolve();
      });
    }).catch(() => null);

    // If requireAuth already sent a response, stop here
    if (res.headersSent) return;

    if (!req.role || !allowedRoles.includes(req.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}. Your role: ${req.role || 'none'}`,
      });
    }
    next();
  };
};

// ── Convenience shortcuts ─────────────────────────────────────────────────────
export const requireAdmin     = requireRole('admin');
export const requireOrganizer = requireRole('organizer', 'admin');
export const requireUser      = requireRole('user', 'organizer', 'admin');














// import jwt from 'jsonwebtoken';

// export const requireAuth = (req, res, next) => {
//   try {
//     const authHeader = req.headers.authorization;
//     if (!authHeader || !authHeader.startsWith('Bearer ')) {
//       return res.status(401).json({ error: 'Authentication required' });
//     }

//     const token = authHeader.split(' ')[1];
//     const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
//     req.wallet = decoded.wallet; // Attach wallet to request
//     next();
//   } catch (error) {
//     return res.status(401).json({ error: 'Invalid or expired token' });
//   }
// };

// export const optionalAuth = (req, res, next) => {
//   try {
//     const authHeader = req.headers.authorization;
//     if (authHeader && authHeader.startsWith('Bearer ')) {
//       const token = authHeader.split(' ')[1];
//       const decoded = jwt.verify(token, process.env.JWT_SECRET);
//       req.wallet = decoded.wallet;
//     }
//     next();
//   } catch (error) {
//     // Token is invalid but not required, so proceed without auth
//     next();
//   }
// };