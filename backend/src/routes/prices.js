const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const prisma = require('../db');
const { auth, requireRole } = require('../middleware/auth');
const { priceUploadLimiter } = require('../middleware/rateLimiter');
const { asyncHandler, AppError } = require('../utils/errors');

const router = express.Router();

// Multer for price images
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '..', '..', 'uploads', 'prices');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `price_${Date.now()}_${Math.random().toString(36).slice(2)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: (parseInt(process.env.MAX_FILE_SIZE_MB || '5')) * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new AppError('ניתן להעלות רק תמונות', 400));
  },
});

// POST /api/prices — upload new price
router.post('/', auth, priceUploadLimiter, upload.single('image'), asyncHandler(async (req, res) => {
  const {
    chainId, barcode, productName, productCategory,
    unitSize, regularPrice, salePrice, saleType,
    saleEndDate, storeLat, storeLng,
  } = req.body;

  if (!chainId || !productName || !regularPrice) {
    throw new AppError('נדרשים: chainId, productName, regularPrice', 400);
  }

  if (!req.file) {
    throw new AppError('נדרש צילום תמונה של המוצר/שלט המחיר', 400);
  }

  // Verify chain exists
  const chain = await prisma.chain.findUnique({ where: { id: chainId } });
  if (!chain) throw new AppError('רשת לא נמצאה', 404);

  // Find or create product
  let product = null;
  if (barcode) {
    product = await prisma.product.findUnique({ where: { barcode } });
  }
  if (!product) {
    product = await prisma.product.create({
      data: {
        barcode: barcode || null,
        name: productName,
        category: productCategory || 'אחר',
        unitSize: unitSize || null,
      },
    });
  }

  const imageUrl = `/uploads/prices/${req.file.filename}`;
  const regPrice = parseFloat(regularPrice);
  const sPrice = salePrice ? parseFloat(salePrice) : null;

  // Check for anomalous price (50%+ deviation from known average)
  const existingPrices = await prisma.price.findMany({
    where: { productId: product.id, status: 'VERIFIED' },
    select: { regularPrice: true },
  });

  let requiredVerifications = 4;
  if (existingPrices.length > 0) {
    const avg = existingPrices.reduce((sum, p) => sum + p.regularPrice, 0) / existingPrices.length;
    if (Math.abs(regPrice - avg) / avg > 0.5) {
      requiredVerifications = 6;
    }
  }

  // Fast track for high-reputation users
  if (req.user.reputation >= 500) {
    requiredVerifications = Math.max(2, requiredVerifications - 2);
  }

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days from verification

  const price = await prisma.price.create({
    data: {
      productId: product.id,
      chainId,
      regularPrice: regPrice,
      salePrice: sPrice,
      saleType: saleType || null,
      saleEndDate: saleEndDate ? new Date(saleEndDate) : null,
      imageUrl,
      storeLat: storeLat ? parseFloat(storeLat) : null,
      storeLng: storeLng ? parseFloat(storeLng) : null,
      uploadedBy: req.user.id,
      deviceId: req.user.deviceId || null,
      status: 'PENDING',
      expiresAt,
    },
  });

  res.status(201).json({
    message: 'המחיר הועלה וממתין לאימות',
    priceId: price.id,
    requiredVerifications,
    status: 'PENDING',
  });
}));

// GET /api/prices/pending — prices awaiting verification
router.get('/pending', auth, requireRole('VERIFIER'), asyncHandler(async (req, res) => {
  const { chainId, page = 1, limit = 20 } = req.query;
  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);

  const where = {
    status: 'PENDING',
    uploadedBy: { not: req.user.id }, // can't verify own prices
    ...(chainId && { chainId }),
    verifications: { none: { verifiedBy: req.user.id } }, // haven't already verified
  };

  const prices = await prisma.price.findMany({
    where,
    include: { product: true, chain: true },
    orderBy: { createdAt: 'desc' },
    skip: (pageNum - 1) * limitNum,
    take: limitNum,
  });

  res.json({
    prices: prices.map((p) => ({
      id: p.id,
      product: {
        id: p.product.id,
        name: p.product.name,
        barcode: p.product.barcode,
        category: p.product.category,
        unitSize: p.product.unitSize,
      },
      chain: {
        id: p.chain.id,
        name: p.chain.name,
      },
      regularPrice: p.regularPrice,
      salePrice: p.salePrice,
      saleType: p.saleType,
      saleEndDate: p.saleEndDate,
      imageUrl: p.imageUrl,
      createdAt: p.createdAt,
      verifications: p.verifications,
      rejections: p.rejections,
    })),
    page: pageNum,
    hasMore: prices.length === limitNum,
  });
}));

// POST /api/prices/:id/verify — verify or reject a price
router.post('/:id/verify', auth, requireRole('VERIFIER'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { decision, comment } = req.body;

  if (!['APPROVED', 'REJECTED', 'UNSURE'].includes(decision)) {
    throw new AppError('החלטה חייבת להיות: APPROVED, REJECTED, או UNSURE', 400);
  }

  const price = await prisma.price.findUnique({ where: { id } });
  if (!price) throw new AppError('מחיר לא נמצא', 404);
  if (price.status !== 'PENDING') throw new AppError('מחיר זה כבר טופל', 400);
  if (price.uploadedBy === req.user.id) throw new AppError('לא ניתן לאמת מחיר שהעלית בעצמך', 400);

  // Check if already verified by this user
  const existing = await prisma.verification.findUnique({
    where: { priceId_verifiedBy: { priceId: id, verifiedBy: req.user.id } },
  });
  if (existing) throw new AppError('כבר אימתת מחיר זה', 400);

  // Create verification
  await prisma.verification.create({
    data: {
      priceId: id,
      verifiedBy: req.user.id,
      decision,
      comment: comment || null,
    },
  });

  // Update counts
  const updates = {};
  if (decision === 'APPROVED') {
    updates.verifications = { increment: 1 };
  } else if (decision === 'REJECTED') {
    updates.rejections = { increment: 1 };
  }

  const updated = await prisma.price.update({
    where: { id },
    data: updates,
  });

  // Check thresholds
  const REQUIRED = 4;
  const REJECT_LIMIT = 3;

  if (updated.verifications >= REQUIRED) {
    // Verify the price
    await prisma.price.update({
      where: { id },
      data: {
        status: 'VERIFIED',
        verifiedAt: new Date(),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    // Award reputation to uploader
    await prisma.user.update({
      where: { id: price.uploadedBy },
      data: { reputation: { increment: 5 } },
    });

    // Award reputation to verifiers
    const verifiers = await prisma.verification.findMany({
      where: { priceId: id, decision: 'APPROVED' },
      select: { verifiedBy: true },
    });
    for (const v of verifiers) {
      await prisma.user.update({
        where: { id: v.verifiedBy },
        data: { reputation: { increment: 3 } },
      });
    }

    res.json({ message: 'המחיר אומת ופורסם!', status: 'VERIFIED' });
  } else if (updated.rejections >= REJECT_LIMIT) {
    // Reject the price
    await prisma.price.update({
      where: { id },
      data: { status: 'REJECTED' },
    });

    // Deduct reputation from uploader
    await prisma.user.update({
      where: { id: price.uploadedBy },
      data: { reputation: { decrement: 5 } },
    });

    res.json({ message: 'המחיר נדחה לאחר 3 דחיות', status: 'REJECTED' });
  } else {
    res.json({
      message: decision === 'APPROVED' ? 'אישרת את המחיר' : 'דחית את המחיר',
      status: 'PENDING',
      verifications: updated.verifications,
      rejections: updated.rejections,
      required: REQUIRED,
    });
  }
}));

// GET /api/prices/:id
router.get('/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const price = await prisma.price.findUnique({
    where: { id },
    include: { product: true, chain: true },
  });

  if (!price) throw new AppError('מחיר לא נמצא', 404);

  res.json({
    id: price.id,
    product: price.product,
    chain: { id: price.chain.id, name: price.chain.name },
    regularPrice: price.regularPrice,
    salePrice: price.salePrice,
    saleType: price.saleType,
    saleEndDate: price.saleEndDate,
    imageUrl: price.imageUrl,
    status: price.status,
    verifications: price.verifications,
    rejections: price.rejections,
    createdAt: price.createdAt,
    verifiedAt: price.verifiedAt,
    expiresAt: price.expiresAt,
  });
}));

module.exports = router;
