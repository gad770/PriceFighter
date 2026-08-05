const express = require('express');
const prisma = require('../db');
const { optionalAuth } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../utils/errors');
const { haversineDistance } = require('../utils/helpers');

const router = express.Router();

// GET /api/home/dashboard?lat=&lng=
router.get('/dashboard', optionalAuth, asyncHandler(async (req, res) => {
  const { lat, lng } = req.query;

  if (!lat || !lng) throw new AppError('נדרש מיקום (lat, lng)', 400);

  const userLat = parseFloat(lat);
  const userLng = parseFloat(lng);

  // 1. Hot sales nearby (top 5)
  let salesPrices = await prisma.price.findMany({
    where: {
      status: 'VERIFIED',
      salePrice: { not: null },
      expiresAt: { gt: new Date() },
    },
    include: { product: true, chain: true },
  });

  const hotSales = salesPrices
    .map((p) => {
      if (!p.chain.lat || !p.chain.lng) return null;
      const distance = haversineDistance(userLat, userLng, p.chain.lat, p.chain.lng);
      if (distance > 10) return null; // within 10km
      const discountPercent = Math.round((1 - p.salePrice / p.regularPrice) * 100);
      return {
        priceId: p.id,
        productName: p.product.name,
        regularPrice: p.regularPrice,
        salePrice: p.salePrice,
        discountPercent,
        chainName: p.chain.name,
        chainId: p.chain.id,
        distance: Math.round(distance * 10) / 10,
        imageUrl: p.imageUrl,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.discountPercent - a.discountPercent)
    .slice(0, 5);

  // 2. Weekly rankings (top 3)
  const periodStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const allPrices = await prisma.price.findMany({
    where: {
      status: 'VERIFIED',
      verifiedAt: { gte: periodStart },
    },
    include: { chain: true },
  });

  const chainScores = {};
  for (const p of allPrices) {
    if (!chainScores[p.chainId]) {
      chainScores[p.chainId] = { chainId: p.chain.id, chainName: p.chain.name, ratios: [] };
    }
  }

  // Simple ranking for dashboard
  const rankings = Object.values(chainScores)
    .map((cs) => ({ ...cs, productCount: 0 }))
    .slice(0, 3);

  // 3. Nearby chains (top 5)
  const allChains = await prisma.chain.findMany({
    where: { isVerified: true, lat: { not: null }, lng: { not: null } },
    include: { _count: { select: { prices: { where: { status: 'VERIFIED' } } } } },
  });

  const nearbyChains = allChains
    .map((c) => ({
      id: c.id,
      name: c.name,
      address: c.address,
      lat: c.lat,
      lng: c.lng,
      distance: Math.round(haversineDistance(userLat, userLng, c.lat, c.lng) * 10) / 10,
      productCount: c._count.prices,
    }))
    .filter((c) => c.distance <= 10)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 5);

  // 4. User's lists (if authenticated)
  let userLists = [];
  if (req.user) {
    const lists = await prisma.productList.findMany({
      where: { createdBy: req.user.id, isActive: true },
      include: { _count: { select: { items: true } } },
      take: 3,
    });
    userLists = lists.map((l) => ({
      id: l.id,
      name: l.name,
      productCount: l._count.items,
    }));
  }

  res.json({
    location: { lat: userLat, lng: userLng },
    hotSales,
    rankings,
    nearbyChains,
    userLists,
  });
}));

module.exports = router;
