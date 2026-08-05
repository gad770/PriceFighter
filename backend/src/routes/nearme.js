const express = require('express');
const prisma = require('../db');
const { optionalAuth } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../utils/errors');
const { haversineDistance, calculateSmartScore, calculateUnitPrice } = require('../utils/helpers');

const router = express.Router();

// GET /api/nearme/cheapest?lat=&lng=&radius=&category=&salesOnly=
router.get('/cheapest', optionalAuth, asyncHandler(async (req, res) => {
  const { lat, lng, radius = 5, category, salesOnly, sort = 'smart', limit = 30 } = req.query;

  if (!lat || !lng) throw new AppError('נדרש מיקום (lat, lng)', 400);

  const userLat = parseFloat(lat);
  const userLng = parseFloat(lng);
  const maxRadius = parseFloat(radius);
  const limitNum = parseInt(limit);

  let prices = await prisma.price.findMany({
    where: {
      status: 'VERIFIED',
      expiresAt: { gt: new Date() },
      ...(category && { product: { category } }),
      ...(salesOnly === 'true' && { salePrice: { not: null } }),
    },
    include: { product: true, chain: true },
  });

  // Calculate distance and filter
  let results = prices
    .map((p) => {
      if (!p.chain.lat || !p.chain.lng) return null;
      const distance = haversineDistance(userLat, userLng, p.chain.lat, p.chain.lng);
      if (distance > maxRadius) return null;

      const effectivePrice = p.salePrice || p.regularPrice;
      const smartScore = calculateSmartScore(effectivePrice, distance);

      return {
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
        effectivePrice,
        chainId: p.chain.id,
        chainName: p.chain.name,
        chainAddress: p.chain.address,
        chainLat: p.chain.lat,
        chainLng: p.chain.lng,
        distance: Math.round(distance * 10) / 10,
        smartScore: Math.round(smartScore * 100) / 100,
        imageUrl: p.imageUrl,
        verifiedAt: p.verifiedAt,
        unitPrice: calculateUnitPrice(effectivePrice, p.product.unitSize),
      };
    })
    .filter(Boolean);

  // Sort
  if (sort === 'price') {
    results.sort((a, b) => a.effectivePrice - b.effectivePrice);
  } else if (sort === 'distance') {
    results.sort((a, b) => a.distance - b.distance);
  } else if (sort === 'smart') {
    results.sort((a, b) => a.smartScore - b.smartScore);
  } else if (sort === 'recent') {
    results.sort((a, b) => new Date(b.verifiedAt) - new Date(a.verifiedAt));
  }

  // Deduplicate by product (keep cheapest)
  const seen = new Set();
  results = results.filter((r) => {
    if (seen.has(r.productId)) return false;
    seen.add(r.productId);
    return true;
  });

  res.json({
    location: { lat: userLat, lng: userLng },
    radius: maxRadius,
    products: results.slice(0, limitNum),
    totalCount: results.length,
  });
}));

// GET /api/nearme/sales?lat=&lng=&radius=
router.get('/sales', optionalAuth, asyncHandler(async (req, res) => {
  const { lat, lng, radius = 5, limit = 30 } = req.query;

  if (!lat || !lng) throw new AppError('נדרש מיקום (lat, lng)', 400);

  const userLat = parseFloat(lat);
  const userLng = parseFloat(lng);
  const maxRadius = parseFloat(radius);

  let prices = await prisma.price.findMany({
    where: {
      status: 'VERIFIED',
      salePrice: { not: null },
      expiresAt: { gt: new Date() },
    },
    include: { product: true, chain: true },
  });

  const results = prices
    .map((p) => {
      if (!p.chain.lat || !p.chain.lng) return null;
      const distance = haversineDistance(userLat, userLng, p.chain.lat, p.chain.lng);
      if (distance > maxRadius) return null;

      const discountPercent = Math.round((1 - p.salePrice / p.regularPrice) * 100);

      return {
        priceId: p.id,
        productId: p.product.id,
        productName: p.product.name,
        category: p.product.category,
        unitSize: p.product.unitSize,
        regularPrice: p.regularPrice,
        salePrice: p.salePrice,
        saleType: p.saleType,
        saleEndDate: p.saleEndDate,
        discountPercent,
        savings: Math.round((p.regularPrice - p.salePrice) * 100) / 100,
        chainId: p.chain.id,
        chainName: p.chain.name,
        distance: Math.round(distance * 10) / 10,
        imageUrl: p.imageUrl,
        verifiedAt: p.verifiedAt,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.discountPercent - a.discountPercent)
    .slice(0, parseInt(limit));

  res.json({ sales: results });
}));

// GET /api/nearme/chains?lat=&lng=&radius=
router.get('/chains', optionalAuth, asyncHandler(async (req, res) => {
  const { lat, lng, radius = 10, limit = 20 } = req.query;

  if (!lat || !lng) throw new AppError('נדרש מיקום (lat, lng)', 400);

  const userLat = parseFloat(lat);
  const userLng = parseFloat(lng);
  const maxRadius = parseFloat(radius);

  const chains = await prisma.chain.findMany({
    where: { isVerified: true, lat: { not: null }, lng: { not: null } },
    include: { _count: { select: { prices: { where: { status: 'VERIFIED' } } } } },
  });

  const results = chains
    .map((c) => ({
      id: c.id,
      name: c.name,
      category: c.category,
      address: c.address,
      lat: c.lat,
      lng: c.lng,
      distance: Math.round(haversineDistance(userLat, userLng, c.lat, c.lng) * 10) / 10,
      productCount: c._count.prices,
      isOfficial: c.isOfficial,
    }))
    .filter((c) => c.distance <= maxRadius)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, parseInt(limit));

  res.json({ chains: results });
}));

module.exports = router;
