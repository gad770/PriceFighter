const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const prisma = require('../db');
const { auth, requireRole } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../utils/errors');

const router = express.Router();

// Multer for chain logos
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '..', '..', 'uploads', 'chains');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `chain_${Date.now()}_${Math.random().toString(36).slice(2)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new AppError('ניתן להעלות רק תמונות', 400));
  },
});

// ============ CHAIN ACCOUNT AUTH MIDDLEWARE ============

const chainAuth = asyncHandler(async (req, res, next) => {
  const apiKey = req.headers['x-chain-api-key'];
  const token = req.headers.authorization?.replace('Bearer ', '');

  // API key auth (for automated integrations)
  if (apiKey) {
    const account = await prisma.chainAccount.findUnique({
      where: { apiKey, status: 'ACTIVE' },
    });
    if (!account) throw new AppError('Invalid chain API key', 401);
    req.chainAccount = account;
    return next();
  }

  // JWT auth — check if user is linked to a chain account
  if (req.user) {
    const account = await prisma.chainAccount.findFirst({
      where: {
        OR: [
          { contactPhone: req.user.phone },
          { verifiedBy: req.user.id },
        ],
        status: 'ACTIVE',
      },
    });
    if (account) {
      req.chainAccount = account;
      return next();
    }
  }

  throw new AppError('Chain account access required', 403);
});

// ============ ADMIN ROUTES (manage chain accounts) ============

// GET /api/chain-portal/accounts — list all chain accounts (admin)
router.get('/accounts', auth, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const accounts = await prisma.chainAccount.findMany({
    include: {
      _count: { select: { deals: true, onlinePrices: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json({
    accounts: accounts.map((a) => ({
      id: a.id,
      chainName: a.chainName,
      chainLogoUrl: a.chainLogoUrl,
      chainWebsite: a.chainWebsite,
      contactName: a.contactName,
      contactPhone: a.contactPhone,
      contactEmail: a.contactEmail,
      status: a.status,
      isVerified: a.isVerified,
      verifiedAt: a.verifiedAt,
      syncEnabled: a.syncEnabled,
      syncInterval: a.syncInterval,
      lastSyncAt: a.lastSyncAt,
      dealsPublished: a.dealsPublished,
      dealsActive: a.dealsActive,
      dealCount: a._count.deals,
      onlinePriceCount: a._count.onlinePrices,
      apiKey: a.apiKey,
      createdAt: a.createdAt,
    })),
  });
}));

// POST /api/chain-portal/accounts — create chain account (admin)
router.post('/accounts', auth, requireRole('ADMIN'), upload.single('logo'), asyncHandler(async (req, res) => {
  const {
    chainName, chainWebsite, contactName, contactPhone, contactEmail,
    apiBaseUrl, apiKeyExternal, syncEnabled, syncInterval,
  } = req.body;

  if (!chainName || !contactName || !contactPhone) {
    throw new AppError('נדרשים: chainName, contactName, contactPhone', 400);
  }

  const logoUrl = req.file ? `/uploads/chains/${req.file.filename}` : null;

  const account = await prisma.chainAccount.create({
    data: {
      chainName,
      chainLogoUrl: logoUrl,
      chainWebsite: chainWebsite || null,
      contactName,
      contactPhone,
      contactEmail: contactEmail || null,
      apiBaseUrl: apiBaseUrl || null,
      apiKeyExternal: apiKeyExternal || null,
      syncEnabled: syncEnabled === 'true' || false,
      syncInterval: parseInt(syncInterval) || 60,
      status: 'PENDING',
    },
  });

  res.status(201).json({
    message: 'חשבון רשת נוצר. ממתין לאישור.',
    account: {
      id: account.id,
      chainName: account.chainName,
      apiKey: account.apiKey,
      status: account.status,
    },
  });
}));

// PUT /api/chain-portal/accounts/:id/verify — verify chain account (admin)
router.put('/accounts/:id/verify', auth, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const { id } = req.params;

  const account = await prisma.chainAccount.update({
    where: { id },
    data: {
      status: 'ACTIVE',
      isVerified: true,
      verifiedAt: new Date(),
      verifiedBy: req.user.id,
    },
  });

  res.json({ message: 'החשבון אוושר', account });
}));

// PUT /api/chain-portal/accounts/:id/suspend — suspend chain account (admin)
router.put('/accounts/:id/suspend', auth, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;

  const account = await prisma.chainAccount.update({
    where: { id },
    data: { status: 'SUSPENDED' },
  });

  res.json({ message: 'החשבון הושעה', account });
}));

// ============ CHAIN PORTAL ROUTES (for chains to publish deals) ============

// POST /api/chain-portal/deals — chain publishes an official deal
router.post('/deals', auth, chainAuth, upload.array('photos', 5), asyncHandler(async (req, res) => {
  const {
    title, description, dealType, category,
    businessName, businessAddress, businessLat, businessLng,
    regularPrice, salePrice, discountPercent,
    startDate, endDate,
    barcode, productName, productBrand, productUnit,
  } = req.body;

  if (!title || !businessName) {
    throw new AppError('נדרשים: title, businessName', 400);
  }

  const deal = await prisma.deal.create({
    data: {
      title,
      description: description || null,
      dealType: dealType || 'SALE',
      category: category || 'general',
      businessName: businessName || req.chainAccount.chainName,
      businessAddress: businessAddress || null,
      businessLat: businessLat ? parseFloat(businessLat) : null,
      businessLng: businessLng ? parseFloat(businessLng) : null,
      regularPrice: regularPrice ? parseFloat(regularPrice) : null,
      salePrice: salePrice ? parseFloat(salePrice) : null,
      discountPercent: discountPercent ? parseInt(discountPercent) : null,
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null,
      expiresAt: endDate ? new Date(endDate) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      barcode: barcode || null,
      productName: productName || null,
      productBrand: productBrand || null,
      productUnit: productUnit || null,
      uploadedBy: req.user.id,
      chainAccountId: req.chainAccount.id,
      isOfficialDeal: true,
      isVerified: true,
      status: 'ACTIVE',
      source: 'WEB',
    },
  });

  // Add photos
  if (req.files) {
    for (const file of req.files) {
      const imageUrl = `/uploads/deals/${file.filename}`;
      await prisma.dealPhoto.create({
        data: { dealId: deal.id, imageUrl, uploadedBy: req.user.id },
      });
    }
  }

  // Update chain account stats
  await prisma.chainAccount.update({
    where: { id: req.chainAccount.id },
    data: {
      dealsPublished: { increment: 1 },
      dealsActive: { increment: 1 },
    },
  });

  res.status(201).json({
    message: 'המבצע פורסם רשמית',
    dealId: deal.id,
  });
}));

// GET /api/chain-portal/deals — list chain's own deals
router.get('/deals', auth, chainAuth, asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;

  const deals = await prisma.deal.findMany({
    where: {
      chainAccountId: req.chainAccount.id,
      ...(status && { status }),
    },
    include: {
      photos: true,
      _count: { select: { reports: true } },
    },
    orderBy: { createdAt: 'desc' },
    skip: (parseInt(page) - 1) * parseInt(limit),
    take: parseInt(limit),
  });

  res.json({
    deals: deals.map((d) => ({
      id: d.id,
      title: d.title,
      description: d.description,
      dealType: d.dealType,
      status: d.status,
      regularPrice: d.regularPrice,
      salePrice: d.salePrice,
      discountPercent: d.discountPercent,
      barcode: d.barcode,
      productName: d.productName,
      reportCount: d.reportCount,
      viewCount: d.viewCount,
      likeCount: d.likeCount,
      endDate: d.endDate,
      createdAt: d.createdAt,
      photos: d.photos.map((p) => ({ id: p.id, url: p.imageUrl })),
    })),
  });
}));

// PUT /api/chain-portal/deals/:id — update deal
router.put('/deals/:id', auth, chainAuth, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { title, description, salePrice, endDate, status } = req.body;

  const deal = await prisma.deal.findUnique({ where: { id } });
  if (!deal) throw new AppError('מבצע לא נמצא', 404);
  if (deal.chainAccountId !== req.chainAccount.id) {
    throw new AppError('אין הרשאה לערוך מבצע זה', 403);
  }

  const updated = await prisma.deal.update({
    where: { id },
    data: {
      ...(title && { title }),
      ...(description && { description }),
      ...(salePrice !== undefined && { salePrice: parseFloat(salePrice) }),
      ...(endDate && { endDate: new Date(endDate), expiresAt: new Date(endDate) }),
      ...(status && { status }),
    },
  });

  res.json({ message: 'המבצע עודכן', deal: updated });
}));

// DELETE /api/chain-portal/deals/:id — delete/expire deal
router.delete('/deals/:id', auth, chainAuth, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const deal = await prisma.deal.findUnique({ where: { id } });
  if (!deal) throw new AppError('מבצע לא נמצא', 404);
  if (deal.chainAccountId !== req.chainAccount.id) {
    throw new AppError('אין הרשאה', 403);
  }

  await prisma.deal.update({
    where: { id },
    data: { status: 'EXPIRED' },
  });

  await prisma.chainAccount.update({
    where: { id: req.chainAccount.id },
    data: { dealsActive: { decrement: 1 } },
  });

  res.json({ message: 'המבצע הוסר' });
}));

// GET /api/chain-portal/stats — dashboard stats for chain
router.get('/stats', auth, chainAuth, asyncHandler(async (req, res) => {
  const accountId = req.chainAccount.id;

  const [totalDeals, activeDeals, totalViews, totalLikes, totalReports] = await Promise.all([
    prisma.deal.count({ where: { chainAccountId: accountId } }),
    prisma.deal.count({ where: { chainAccountId: accountId, status: 'ACTIVE' } }),
    prisma.deal.aggregate({ where: { chainAccountId: accountId }, _sum: { viewCount: true } }),
    prisma.deal.aggregate({ where: { chainAccountId: accountId }, _sum: { likeCount: true } }),
    prisma.deal.aggregate({ where: { chainAccountId: accountId }, _sum: { reportCount: true } }),
  ]);

  res.json({
    chainName: req.chainAccount.chainName,
    totalDeals,
    activeDeals,
    totalViews: totalViews._sum.viewCount || 0,
    totalLikes: totalLikes._sum.likeCount || 0,
    totalReports: totalReports._sum.reportCount || 0,
    onlinePriceCount: await prisma.onlinePrice.count({ where: { chainAccountId: accountId } }),
  });
}));

// POST /api/chain-portal/prices — bulk upload online prices (for comparison)
router.post('/prices', auth, chainAuth, asyncHandler(async (req, res) => {
  const { prices } = req.body;

  if (!Array.isArray(prices) || prices.length === 0) {
    throw new AppError('נדרש מערך prices', 400);
  }

  const results = [];
  for (const p of prices) {
    if (!p.barcode || !p.productName || p.regularPrice === undefined) {
      results.push({ barcode: p.barcode, success: false, error: 'Missing fields' });
      continue;
    }

    // Upsert: replace existing price for same chain + barcode
    const existing = await prisma.onlinePrice.findFirst({
      where: { chainAccountId: req.chainAccount.id, barcode: p.barcode },
    });

    if (existing) {
      await prisma.onlinePrice.update({
        where: { id: existing.id },
        data: {
          productName: p.productName,
          productCategory: p.category || null,
          productBrand: p.brand || null,
          productUnit: p.unit || null,
          regularPrice: parseFloat(p.regularPrice),
          salePrice: p.salePrice ? parseFloat(p.salePrice) : null,
          saleType: p.saleType || null,
          saleEndDate: p.saleEndDate ? new Date(p.saleEndDate) : null,
          productUrl: p.productUrl || null,
          imageUrl: p.imageUrl || null,
          inStock: p.inStock !== false,
          scrapedAt: new Date(),
        },
      });
    } else {
      await prisma.onlinePrice.create({
        data: {
          chainAccountId: req.chainAccount.id,
          barcode: p.barcode,
          productName: p.productName,
          productCategory: p.category || null,
          productBrand: p.brand || null,
          productUnit: p.unit || null,
          regularPrice: parseFloat(p.regularPrice),
          salePrice: p.salePrice ? parseFloat(p.salePrice) : null,
          saleType: p.saleType || null,
          saleEndDate: p.saleEndDate ? new Date(p.saleEndDate) : null,
          productUrl: p.productUrl || null,
          imageUrl: p.imageUrl || null,
          inStock: p.inStock !== false,
        },
      });
    }

    results.push({ barcode: p.barcode, success: true });
  }

  res.json({
    message: `${results.filter((r) => r.success).length}/${prices.length} מחירים עודכנו`,
    results,
  });
}));

module.exports = router;
