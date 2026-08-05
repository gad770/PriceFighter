const express = require('express');
const jwt = require('jsonwebtoken');
const prisma = require('../db');
const { auth, optionalAuth } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../utils/errors');
const { generateTokens, generateOtp, sendOtp } = require('../utils/helpers');

const router = express.Router();

// POST /api/auth/register — request OTP
router.post('/register', asyncHandler(async (req, res) => {
  const { phone, displayName } = req.body;

  if (!phone || !/^\+?972\d{8,9}$|^0\d{8,9}$/.test(phone.replace(/[\s-]/g, ''))) {
    throw new AppError('מספר טלפון לא תקין', 400);
  }

  const normalizedPhone = phone.replace(/[\s-]/g, '');

  // Check if user already exists
  const existing = await prisma.user.findUnique({ where: { phone: normalizedPhone } });
  if (existing) {
    throw new AppError('משתמש כבר קיים עם מספר זה. התחבר.', 409);
  }

  // Generate and store OTP
  const code = generateOtp();
  await prisma.otpCode.create({
    data: {
      phone: normalizedPhone,
      code,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000), // 5 min
    },
  });

  await sendOtp(normalizedPhone, code);

  const isMock = (process.env.SMS_PROVIDER || 'mock') === 'mock';
  res.json({ message: 'קוד אימות נשלח לטלפון', phone: normalizedPhone, ...(isMock ? { devCode: code } : {}) });
}));

// POST /api/auth/verify-otp — verify OTP and create/login user
router.post('/verify-otp', asyncHandler(async (req, res) => {
  const { phone, code, displayName } = req.body;

  if (!phone || !code) {
    throw new AppError('נדרשים טלפון וקוד אימות', 400);
  }

  const otp = await prisma.otpCode.findFirst({
    where: {
      phone,
      code,
      used: false,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!otp) {
    throw new AppError('קוד אימות שגוי או פג תוקף', 400);
  }

  // Mark OTP as used
  await prisma.otpCode.update({ where: { id: otp.id }, data: { used: true } });

  // Find or create user
  let user = await prisma.user.findUnique({ where: { phone } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        phone,
        displayName: displayName || `משתמש ${phone.slice(-4)}`,
        role: 'REGISTERED',
      },
    });
  }

  // Update last active
  await prisma.user.update({
    where: { id: user.id },
    data: { lastActive: new Date() },
  });

  const tokens = generateTokens(user.id);

  res.json({
    message: 'התחברת בהצלחה',
    user: {
      id: user.id,
      phone: user.phone,
      displayName: user.displayName,
      reputation: user.reputation,
      role: user.role,
    },
    ...tokens,
  });
}));

// POST /api/auth/login — request OTP for existing user
router.post('/login', asyncHandler(async (req, res) => {
  const { phone } = req.body;

  if (!phone) throw new AppError('נדרש מספר טלפון', 400);

  const user = await prisma.user.findUnique({ where: { phone } });
  if (!user) {
    throw new AppError('משתמש לא נמצא. הירשם תחילה.', 404);
  }

  const code = generateOtp();
  await prisma.otpCode.create({
    data: {
      phone,
      code,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      userId: user.id,
    },
  });

  await sendOtp(phone, code);

  const isMock = (process.env.SMS_PROVIDER || 'mock') === 'mock';
  res.json({ message: 'קוד אימות נשלח לטלפון', ...(isMock ? { devCode: code } : {}) });
}));

// POST /api/auth/refresh
router.post('/refresh', asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) throw new AppError('נדרש refresh token', 400);

  try {
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
    if (!user) throw new AppError('משתמש לא נמצא', 404);

    const tokens = generateTokens(user.id);
    res.json(tokens);
  } catch {
    throw new AppError('Refresh token לא תקין', 401);
  }
}));

// GET /api/auth/me
router.get('/me', auth, asyncHandler(async (req, res) => {
  res.json({
    user: {
      id: req.user.id,
      phone: req.user.phone,
      email: req.user.email,
      displayName: req.user.displayName,
      reputation: req.user.reputation,
      role: req.user.role,
    },
  });
}));

module.exports = router;
