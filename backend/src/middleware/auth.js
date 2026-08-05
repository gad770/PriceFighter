const jwt = require('jsonwebtoken');
const prisma = require('../db');

/**
 * Authenticate user from JWT in Authorization header
 */
async function auth(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'נדרשת התחברות' });
    }

    const token = header.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true, phone: true, email: true, displayName: true,
        reputation: true, role: true, isBanned: true, isSuspended: true,
        suspendedUntil: true, deviceId: true,
      },
    });

    if (!user) {
      return res.status(401).json({ error: 'משתמש לא נמצא' });
    }

    if (user.isBanned) {
      return res.status(403).json({ error: 'חשבונך נחסם. לערעור: support@pricefighter.app' });
    }

    if (user.isSuspended) {
      if (user.suspendedUntil && user.suspendedUntil > new Date()) {
        return res.status(403).json({ error: `חשבונך הושעה עד ${user.suspendedUntil.toLocaleDateString('he-IL')}` });
      }
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'תוקף החיבור פג. התחבר מחדש.' });
    }
    return res.status(401).json({ error: 'נדרשת התחברות' });
  }
}

/**
 * Optional auth — doesn't fail if no token, but sets req.user if present
 */
async function optionalAuth(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return next();
    }
    const token = header.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true, phone: true, displayName: true,
        reputation: true, role: true, isBanned: true,
      },
    });
    if (user && !user.isBanned) {
      req.user = user;
    }
  } catch {
    // ignore
  }
  next();
}

/**
 * Require specific role or higher
 */
function requireRole(minRole) {
  const hierarchy = { GUEST: 0, REGISTERED: 1, VERIFIER: 2, MODERATOR: 3, ADMIN: 4 };
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'נדרשת התחברות' });
    if (hierarchy[req.user.role] < hierarchy[minRole]) {
      return res.status(403).json({ error: 'אין הרשאה לפעולה זו' });
    }
    next();
  };
}

module.exports = { auth, optionalAuth, requireRole };
