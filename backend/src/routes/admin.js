const express = require('express');
const prisma = require('../db');
const { auth, requireRole } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../utils/errors');

const router = express.Router();

// All admin routes require MODERATOR+
router.use(auth, requireRole('MODERATOR'));

// GET /api/admin/users
router.get('/users', asyncHandler(async (req, res) => {
  const { page = 1, limit = 50, role, banned, search } = req.query;
  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);

  const where = {};
  if (role) where.role = role.toUpperCase();
  if (banned === 'true') where.isBanned = true;
  if (search) where.displayName = { contains: search, mode: 'insensitive' };

  const users = await prisma.user.findMany({
    where,
    select: {
      id: true, phone: true, displayName: true, reputation: true,
      role: true, isBanned: true, isSuspended: true, suspendedUntil: true,
      createdAt: true, lastActive: true,
      _count: { select: { prices: true, verifications: true } },
    },
    skip: (pageNum - 1) * limitNum,
    take: limitNum,
    orderBy: { createdAt: 'desc' },
  });

  res.json({ users, page: pageNum });
}));

// PUT /api/admin/users/:id/suspend
router.put('/users/:id/suspend', requireRole('MODERATOR'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { days = 7, reason } = req.body;

  const suspendedUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  await prisma.user.update({
    where: { id },
    data: { isSuspended: true, suspendedUntil },
  });

  await prisma.auditLog.create({
    data: {
      adminId: req.user.id,
      action: 'SUSPEND_USER',
      targetType: 'user',
      targetId: id,
      details: { days, reason, suspendedUntil },
    },
  });

  await prisma.notification.create({
    data: {
      userId: id,
      type: 'SUSPENDED',
      title: 'חשבונך הושעה',
      body: `חשבונך הושעה ל-${days} ימים. סיבה: ${reason || 'לא צוינה'}`,
    },
  });

  res.json({ message: 'המשתמש הושעה', suspendedUntil });
}));

// PUT /api/admin/users/:id/ban (ADMIN only)
router.put('/users/:id/ban', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;

  await prisma.user.update({
    where: { id },
    data: { isBanned: true, isSuspended: false },
  });

  await prisma.auditLog.create({
    data: {
      adminId: req.user.id,
      action: 'BAN_USER',
      targetType: 'user',
      targetId: id,
      details: { reason },
    },
  });

  res.json({ message: 'המשתמש נחסם' });
}));

// PUT /api/admin/devices/:id/ban (ADMIN only)
router.put('/devices/:id/ban', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;

  const device = await prisma.device.findUnique({ where: { id } });
  if (!device) throw new AppError('מכשיר לא נמצא', 404);

  await prisma.device.update({
    where: { id },
    data: {
      isBanned: true,
      bannedReason: reason,
      bannedAt: new Date(),
      bannedBy: req.user.id,
    },
  });

  await prisma.auditLog.create({
    data: {
      adminId: req.user.id,
      action: 'BAN_DEVICE',
      targetType: 'device',
      targetId: id,
      details: { reason, fingerprint: device.deviceFingerprint },
    },
  });

  res.json({ message: 'המכשיר נחסם' });
}));

// PUT /api/admin/users/:id/role (ADMIN only)
router.put('/users/:id/role', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { role } = req.body;

  const validRoles = ['REGISTERED', 'VERIFIER', 'MODERATOR', 'ADMIN'];
  if (!validRoles.includes(role)) throw new AppError('תפקיד לא תקין', 400);

  await prisma.user.update({
    where: { id },
    data: { role },
  });

  await prisma.auditLog.create({
    data: {
      adminId: req.user.id,
      action: 'CHANGE_ROLE',
      targetType: 'user',
      targetId: id,
      details: { newRole: role },
    },
  });

  res.json({ message: 'התפקיד עודכן' });
}));

// GET /api/admin/flags — automatic fraud flags
router.get('/flags', asyncHandler(async (req, res) => {
  // Users with multiple accounts from same device
  const deviceFlags = await prisma.user.groupBy({
    by: ['deviceId'],
    where: { deviceId: { not: null } },
    _count: { id: true },
    having: { id: { _count: { gt: 1 } } },
  });

  // Users with many rejections
  const rejectionFlags = await prisma.user.findMany({
    where: {
      prices: { some: { status: 'REJECTED' } },
    },
    select: {
      id: true, displayName: true, phone: true,
      _count: { select: { prices: { where: { status: 'REJECTED' } } } },
    },
  });

  // Users who only approve (never reject)
  const approverOnlyFlags = await prisma.user.findMany({
    where: {
      verifications: { some: { decision: 'APPROVED' } },
      verifications: { none: { decision: 'REJECTED' } },
    },
    select: {
      id: true, displayName: true,
      _count: { select: { verifications: true } },
    },
  });

  res.json({
    flags: {
      multipleAccounts: deviceFlags,
      highRejections: rejectionFlags.filter((u) => u._count.prices >= 3),
      approverOnly: approverOnlyFlags.filter((u) => u._count.verifications >= 10),
    },
  });
}));

// GET /api/admin/audit-log
router.get('/audit-log', asyncHandler(async (req, res) => {
  const { page = 1, limit = 50, adminId, action } = req.query;
  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);

  const where = {};
  if (adminId) where.adminId = adminId;
  if (action) where.action = { contains: action };

  const logs = await prisma.auditLog.findMany({
    where,
    include: {
      admin: { select: { id: true, displayName: true } },
    },
    skip: (pageNum - 1) * limitNum,
    take: limitNum,
    orderBy: { createdAt: 'desc' },
  });

  res.json({ logs, page: pageNum });
}));

module.exports = router;
