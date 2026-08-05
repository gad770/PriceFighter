const express = require('express');
const prisma = require('../db');
const { asyncHandler } = require('../utils/errors');

const router = express.Router();

// GET /api/rankings?period=weekly&category=general
router.get('/', asyncHandler(async (req, res) => {
  const { period = 'weekly', category = 'general' } = req.query;

  const periodDays = { weekly: 7, monthly: 30, quarterly: 90 };
  const days = periodDays[period] || 7;

  const periodStart = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const periodEnd = new Date();

  // Get all verified prices in period
  const prices = await prisma.price.findMany({
    where: {
      status: 'VERIFIED',
      verifiedAt: { gte: periodStart, lte: periodEnd },
    },
    include: { product: true, chain: true },
  });

  // Group by product, calculate average price across all chains
  const productAvg = {};
  for (const p of prices) {
    const effective = p.salePrice || p.regularPrice;
    if (!productAvg[p.productId]) productAvg[p.productId] = { sum: 0, count: 0 };
    productAvg[p.productId].sum += effective;
    productAvg[p.productId].count += 1;
  }

  // Only include products tracked in at least 3 chains
  const validProducts = Object.entries(productAvg)
    .filter(([_, v]) => v.count >= 3)
    .map(([pid, v]) => ({ productId: pid, avg: v.sum / v.count }));

  // Calculate score per chain
  const chainScores = {};
  for (const p of prices) {
    if (!validProducts.find((vp) => vp.productId === p.productId)) continue;
    const effective = p.salePrice || p.regularPrice;
    const avg = productAvg[p.productId].sum / productAvg[p.productId].count;
    const ratio = effective / avg;

    if (!chainScores[p.chainId]) {
      chainScores[p.chainId] = { chainId: p.chainId, chainName: p.chain.name, ratios: [], productCount: 0 };
    }
    chainScores[p.chainId].ratios.push(ratio);
    chainScores[p.chainId].productCount += 1;
  }

  // Calculate final score (100 = average)
  const rankings = Object.values(chainScores)
    .map((cs) => ({
      chainId: cs.chainId,
      chainName: cs.chainName,
      score: Math.round((cs.ratios.reduce((a, b) => a + b, 0) / cs.ratios.length) * 100 * 10) / 10,
      productsTracked: cs.productCount,
    }))
    .sort((a, b) => a.score - b.score)
    .map((c, i) => ({ rank: i + 1, ...c }));

  res.json({
    period,
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    rankings: rankings.slice(0, 20),
  });
}));

module.exports = router;
