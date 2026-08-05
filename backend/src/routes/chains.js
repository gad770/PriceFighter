const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const prisma = require('../db');
const { auth, optionalAuth, requireRole } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../utils/errors');
const { haversineDistance } = require('../utils/helpers');

const router = express.Router();

// Multer config for chain images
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
  limits: { fileSize: (parseInt(process.env.MAX_FILE_SIZE_MB || '5')) * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new AppError('ניתן להעלות רק תמונות', 400));
  },
});

// GET /api/chains — list chains with filtering
router.get('/', optionalAuth, asyncHandler(async (req, res) => {
  const { lat, lng, radius, category, search, sort, page = 1, limit = 20 } = req.query;
  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);

  const where = { isVerified: true };
  if (category) where.category = category.toUpperCase();
  if (search) where.name = { contains: search, mode: 'insensitive' };

  let chains = await prisma.chain.findMany({
    where,
    include: {
      _count: { select: { prices: { where: { status: 'VERIFIED' } } } },
      images: { take: 1 },
    },
    skip: (pageNum - 1) * limitNum,
    take: limitNum,
  });

  // Add distance if user location provided
  if (lat && lng) {
    const userLat = parseFloat(lat);
    const userLng = parseFloat(lng);
    const maxRadius = radius ? parseFloat(radius) : null;

    chains = chains
      .map((chain) => {
        let distance = null;
        if (chain.lat && chain.lng) {
          distance = haversineDistance(userLat, userLng, chain.lat, chain.lng);
        }
        return { ...chain, distance };
      })
      .filter((chain) => (maxRadius ? chain.distance !== null && chain.distance <= maxRadius : true));

    if (sort === 'distance') {
      chains.sort((a, b) => (a.distance || Infinity) - (b.distance || Infinity));
    }
  }

  res.json({
    chains: chains.map((c) => ({
      id: c.id,
      name: c.name,
      category: c.category,
      logoUrl: c.logoUrl,
      address: c.address,
      distance: c.distance ? Math.round(c.distance * 10) / 10 : null,
      productCount: c._count.prices,
      imageUrl: c.images[0]?.imageUrl || null,
      isOfficial: c.isOfficial,
    })),
    page: pageNum,
    hasMore: chains.length === limitNum,
  });
}));

// GET /api/chains/:id — chain details
router.get('/:id', optionalAuth, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { lat, lng } = req.query;

  const chain = await prisma.chain.findUnique({
    where: { id },
    include: {
      images: true,
      _count: { select: { prices: { where: { status: 'VERIFIED' } } } },
    },
  });

  if (!chain) throw new AppError('רשת לא נמצאה', 404);

  let distance = null;
  if (lat && lng && chain.lat && chain.lng) {
    distance = haversineDistance(parseFloat(lat), parseFloat(lng), chain.lat, chain.lng);
  }

  res.json({
    id: chain.id,
    name: chain.name,
    description: chain.description,
    category: chain.category,
    logoUrl: chain.logoUrl,
    address: chain.address,
    lat: chain.lat,
    lng: chain.lng,
    distance: distance ? Math.round(distance * 10) / 10 : null,
    isOfficial: chain.isOfficial,
    isVerified: chain.isVerified,
    productCount: chain._count.prices,
    images: chain.images.map((img) => ({
      id: img.id,
      url: img.imageUrl,
      isVerified: img.isVerified,
    })),
  });
}));

// POST /api/chains — create new chain
router.post('/', auth, asyncHandler(async (req, res) => {
  const { name, description, category, address, lat, lng, logoUrl } = req.body;

  if (!name) throw new AppError('נדרש שם רשת', 400);

  const chain = await prisma.chain.create({
    data: {
      name,
      description,
      category: (category || 'FOOD').toUpperCase(),
      address,
      lat: lat ? parseFloat(lat) : null,
      lng: lng ? parseFloat(lng) : null,
      logoUrl,
      createdBy: req.user.id,
      isVerified: req.user.role === 'MODERATOR' || req.user.role === 'ADMIN',
    },
  });

  res.status(201).json({
    message: 'הרשת נוספה בהצלחה',
    chain,
  });
}));

// PUT /api/chains/:id — edit chain (moderator+)
router.put('/:id', auth, requireRole('MODERATOR'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, description, category, address, lat, lng, logoUrl, isOfficial } = req.body;

  const chain = await prisma.chain.update({
    where: { id },
    data: {
      ...(name && { name }),
      ...(description !== undefined && { description }),
      ...(category && { category: category.toUpperCase() }),
      ...(address !== undefined && { address }),
      ...(lat !== undefined && { lat: lat ? parseFloat(lat) : null }),
      ...(lng !== undefined && { lng: lng ? parseFloat(lng) : null }),
      ...(logoUrl !== undefined && { logoUrl }),
      ...(isOfficial !== undefined && { isOfficial }),
    },
  });

  res.json({ chain });
}));

// GET /api/chains/:id/products — products & prices in chain
router.get('/:id/products', optionalAuth, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { search, sort, page = 1, limit = 20 } = req.query;
  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);

  const where = {
    chainId: id,
    status: 'VERIFIED',
    ...(search && { product: { name: { contains: search, mode: 'insensitive' } } }),
  };

  let prices = await prisma.price.findMany({
    where,
    include: { product: true },
    skip: (pageNum - 1) * limitNum,
    take: limitNum,
  });

  if (sort === 'price') {
    prices.sort((a, b) => (a.salePrice || a.regularPrice) - (b.salePrice || b.regularPrice));
  } else if (sort === 'sale') {
    prices.sort((a, b) => (b.salePrice ? 1 : 0) - (a.salePrice ? 1 : 0));
  } else {
    prices.sort((a, b) => b.createdAt - a.createdAt);
  }

  res.json({
    products: prices.map((p) => ({
      priceId: p.id,
      productId: p.product.id,
      productName: p.product.name,
      barcode: p.product.barcode,
      category: p.product.category,
      unitSize: p.product.unitSize,
      brand: p.product.brand,
      regularPrice: p.regularPrice,
      salePrice: p.salePrice,
      saleType: p.saleType,
      saleEndDate: p.saleEndDate,
      imageUrl: p.imageUrl,
      verifiedAt: p.verifiedAt,
      expiresAt: p.expiresAt,
    })),
    page: pageNum,
    hasMore: prices.length === limitNum,
  });
}));

// GET /api/chains/:id/images
router.get('/:id/images', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const images = await prisma.chainImage.findMany({
    where: { chainId: id },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ images: images.map((img) => ({ id: img.id, url: img.imageUrl, isVerified: img.isVerified })) });
}));

// POST /api/chains/:id/images
router.post('/:id/images', auth, upload.single('image'), asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (!req.file) throw new AppError('נדרש קובץ תמונה', 400);

  const chain = await prisma.chain.findUnique({ where: { id } });
  if (!chain) throw new AppError('רשת לא נמצאה', 404);

  const imageUrl = `/uploads/chains/${req.file.filename}`;
  const image = await prisma.chainImage.create({
    data: {
      chainId: id,
      imageUrl,
      uploadedBy: req.user.id,
    },
  });

  res.status(201).json({ message: 'תמונה הועלתה', image });
}));

module.exports = router;
