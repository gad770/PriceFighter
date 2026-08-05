const express = require('express');
const prisma = require('../db');
const { optionalAuth } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../utils/errors');
const { haversineDistance } = require('../utils/helpers');

const router = express.Router();

// GET /api/community/feed?lat=&lng=&page=&limit=
router.get('/feed', optionalAuth, asyncHandler(async (req, res) => {
  const { lat, lng, page = 1, limit = 20 } = req.query;

  if (!lat || !lng) throw new AppError('נדרש מיקום (lat, lng)', 400);

  const userLat = parseFloat(lat);
  const userLng = parseFloat(lng);
  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);

  // Get recently verified prices nearby
  let prices = await prisma.price.findMany({
    where: {
      status: 'VERIFIED',
      verifiedAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }, // last 24h
    },
    include: { product: true, chain: true, user: { select: { displayName: true } } },
  });

  const feed = prices
    .map((p) => {
      if (!p.chain.lat || !p.chain.lng) return null;
      const distance = haversineDistance(userLat, userLng, p.chain.lat, p.chain.lng);
      if (distance > 15) return null;

      return {
        type: p.salePrice ? 'SALE' : 'PRICE_UPDATE',
        priceId: p.id,
        productName: p.product.name,
        regularPrice: p.regularPrice,
        salePrice: p.salePrice,
        chainName: p.chain.name,
        chainId: p.chain.id,
        distance: Math.round(distance * 10) / 10,
        uploadedBy: p.user?.displayName || 'אנונימי',
        verifiedAt: p.verifiedAt,
        imageUrl: p.imageUrl,
      };
    })
    .filter(Boolean)
    .sort((a, b) => new Date(b.verifiedAt) - new Date(a.verifiedAt))
    .slice((pageNum - 1) * limitNum, pageNum * limitNum);

  res.json({ feed, page: pageNum });
}));

// GET /api/leaderboard?period=weekly
router.get('/leaderboard', asyncHandler(async (req, res) => {
  const { period = 'weekly' } = req.query;

  const periodDays = { daily: 1, weekly: 7, monthly: 30 };
  const days = periodDays[period] || 7;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const leaders = await prisma.user.findMany({
    where: {
      prices: { some: { status: 'VERIFIED', verifiedAt: { gte: since } } },
    },
    select: {
      id: true,
      displayName: true,
      reputation: true,
      _count: {
        select: {
          prices: { where: { status: 'VERIFIED', verifiedAt: { gte: since } } },
        },
      },
    },
    orderBy: {
      prices: { _count: 'desc' },
    },
    take: 20,
  });

  res.json({
    period,
    leaders: leaders.map((l, i) => ({
      rank: i + 1,
      userId: l.id,
      displayName: l.displayName,
      reputation: l.reputation,
      verifiedPrices: l._count.prices,
    })),
  });
}));

module.exports = router;
