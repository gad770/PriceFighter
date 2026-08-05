const express = require('express');
const prisma = require('../db');
const { auth, optionalAuth } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../utils/errors');
const { haversineDistance } = require('../utils/helpers');

const router = express.Router();

// ============ BASKET MANAGEMENT ============

// GET /api/compare/baskets — list user's baskets
router.get('/baskets', auth, asyncHandler(async (req, res) => {
  const baskets = await prisma.comparisonBasket.findMany({
    where: {
      OR: [
        { createdBy: req.user.id },
        { type: 'PUBLIC' },
        { type: 'OFFICIAL' },
      ],
      isActive: true,
    },
    include: {
      _count: { select: { items: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json({
    baskets: baskets.map((b) => ({
      id: b.id,
      name: b.name,
      description: b.description,
      type: b.type,
      itemCount: b._count.items,
      isMine: b.createdBy === req.user.id,
    })),
  });
}));

// POST /api/compare/baskets — create basket
router.post('/baskets', auth, asyncHandler(async (req, res) => {
  const { name, description, type = 'PERSONAL' } = req.body;
  if (!name) throw new AppError('נדרש שם סל', 400);

  const basket = await prisma.comparisonBasket.create({
    data: {
      name,
      description: description || null,
      type,
      createdBy: req.user.id,
    },
  });

  res.status(201).json({ basket });
}));

// GET /api/compare/baskets/:id — get basket with items
router.get('/baskets/:id', auth, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const basket = await prisma.comparisonBasket.findUnique({
    where: { id },
    include: { items: true },
  });

  if (!basket) throw new AppError('סל לא נמצא', 404);

  res.json({
    id: basket.id,
    name: basket.name,
    description: basket.description,
    type: basket.type,
    items: basket.items.map((item) => ({
      id: item.id,
      barcode: item.barcode,
      productName: item.productName,
      quantity: item.quantity,
    })),
  });
}));

// POST /api/compare/baskets/:id/items — add item to basket
router.post('/baskets/:id/items', auth, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { barcode, productName, quantity = 1 } = req.body;

  if (!barcode || !productName) {
    throw new AppError('נדרשים: barcode, productName', 400);
  }

  const basket = await prisma.comparisonBasket.findUnique({ where: { id } });
  if (!basket) throw new AppError('סל לא נמצא', 404);

  // Check if item already exists
  const existing = await prisma.comparisonBasketItem.findFirst({
    where: { basketId: id, barcode },
  });

  if (existing) {
    const updated = await prisma.comparisonBasketItem.update({
      where: { id: existing.id },
      data: { quantity: existing.quantity + quantity },
    });
    return res.json({ item: updated });
  }

  const item = await prisma.comparisonBasketItem.create({
    data: { basketId: id, barcode, productName, quantity },
  });

  res.status(201).json({ item });
}));

// DELETE /api/compare/baskets/:id/items/:itemId — remove item
router.delete('/baskets/:id/items/:itemId', auth, asyncHandler(async (req, res) => {
  const { id, itemId } = req.params;

  await prisma.comparisonBasketItem.delete({
    where: { id: itemId },
  });

  res.json({ message: 'פריט הוסר' });
}));

// ============ PRICE COMPARISON ============

// GET /api/compare/baskets/:id/compare — compare basket prices across all chains
router.get('/baskets/:id/compare', optionalAuth, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { lat, lng } = req.query;

  const basket = await prisma.comparisonBasket.findUnique({
    where: { id },
    include: { items: true },
  });

  if (!basket) throw new AppError('סל לא נמצא', 404);
  if (basket.items.length === 0) throw new AppError('הסל ריק', 400);

  const barcodes = basket.items.map((i) => i.barcode);

  // Get all online prices for these barcodes
  const onlinePrices = await prisma.onlinePrice.findMany({
    where: { barcode: { in: barcodes }, inStock: true },
    include: {
      chainAccount: { select: { id: true, chainName: true, chainLogoUrl: true } },
    },
  });

  // Get all community deals for these barcodes
  const communityDeals = await prisma.deal.findMany({
    where: {
      barcode: { in: barcodes },
      status: 'ACTIVE',
    },
    include: {
      photos: { take: 1 },
    },
  });

  // Group by chain
  const chainMap = new Map();

  // Add online prices
  for (const price of onlinePrices) {
    const chainId = price.chainAccountId;
    if (!chainMap.has(chainId)) {
      chainMap.set(chainId, {
        chainId,
        chainName: price.chainAccount.chainName,
        chainLogo: price.chainAccount.chainLogoUrl,
        source: 'online',
        items: new Map(),
        totalRegular: 0,
        totalSale: 0,
        itemsFound: 0,
      });
    }

    const chain = chainMap.get(chainId);
    const basketItem = basket.items.find((i) => i.barcode === price.barcode);
    const qty = basketItem?.quantity || 1;

    const effectivePrice = price.salePrice || price.regularPrice;
    chain.items.set(price.barcode, {
      barcode: price.barcode,
      productName: price.productName,
      regularPrice: price.regularPrice,
      salePrice: price.salePrice,
      effectivePrice,
      quantity: qty,
      lineTotal: effectivePrice * qty,
      isOnSale: !!price.salePrice,
      productUrl: price.productUrl,
    });
  }

  // Add community deals as a separate "source" per business
  for (const deal of communityDeals) {
    const key = `deal_${deal.id}`;
    if (!chainMap.has(key)) {
      chainMap.set(key, {
        chainId: key,
        chainName: deal.businessName,
        chainLogo: null,
        source: 'community',
        isOfficial: deal.isOfficialDeal,
        dealId: deal.id,
        items: new Map(),
        totalRegular: 0,
        totalSale: 0,
        itemsFound: 0,
        distance: (lat && lng && deal.businessLat && deal.businessLng)
          ? Math.round(haversineDistance(parseFloat(lat), parseFloat(lng), deal.businessLat, deal.businessLng) * 10) / 10
          : null,
      });
    }

    const chain = chainMap.get(key);
    const basketItem = basket.items.find((i) => i.barcode === deal.barcode);
    const qty = basketItem?.quantity || 1;

    const effectivePrice = deal.salePrice || deal.regularPrice;
    if (effectivePrice) {
      chain.items.set(deal.barcode, {
        barcode: deal.barcode,
        productName: deal.productName || basketItem?.productName || deal.title,
        regularPrice: deal.regularPrice,
        salePrice: deal.salePrice,
        effectivePrice,
        quantity: qty,
        lineTotal: effectivePrice * qty,
        isOnSale: !!deal.salePrice,
        reportCount: deal.reportCount,
        isVerified: deal.isVerified,
      });
    }
  }

  // Calculate totals and prepare results
  const results = [];
  for (const chain of chainMap.values()) {
    let totalRegular = 0;
    let totalSale = 0;
    let itemsFound = 0;
    const itemsList = [];

    for (const [barcode, item] of chain.items) {
      totalRegular += (item.regularPrice || item.effectivePrice) * item.quantity;
      totalSale += item.effectivePrice * item.quantity;
      itemsFound++;
      itemsList.push(item);
    }

    // Check which basket items are missing
    const missingBarcodes = basket.items
      .filter((i) => !chain.items.has(i.barcode))
      .map((i) => ({ barcode: i.barcode, productName: i.productName }));

    results.push({
      chainId: chain.chainId,
      chainName: chain.chainName,
      chainLogo: chain.chainLogo,
      source: chain.source,
      isOfficial: chain.isOfficial || false,
      dealId: chain.dealId,
      distance: chain.distance,
      itemsFound,
      totalItems: basket.items.length,
      totalRegular: Math.round(totalRegular * 100) / 100,
      totalSale: Math.round(totalSale * 100) / 100,
      totalSavings: Math.round((totalRegular - totalSale) * 100) / 100,
      items: itemsList,
      missing: missingBarcodes,
    });
  }

  // Sort by total sale price (cheapest first)
  results.sort((a, b) => a.totalSale - b.totalSale);

  // Find per-item best price
  const bestPrices = {};
  for (const item of basket.items) {
    let best = null;
    for (const chain of results) {
      const found = chain.items.find((i) => i.barcode === item.barcode);
      if (found && (!best || found.effectivePrice < best.price)) {
        best = { price: found.effectivePrice, chainName: chain.chainName };
      }
    }
    if (best) {
      bestPrices[item.barcode] = best;
    }
  }

  res.json({
    basket: {
      id: basket.id,
      name: basket.name,
      itemCount: basket.items.length,
    },
    results,
    bestPrices,
    cheapestChain: results[0] || null,
    summary: {
      totalChains: results.length,
      priceRange: results.length > 0
        ? { min: results[0].totalSale, max: results[results.length - 1].totalSale }
        : null,
      potentialSavings: results.length > 1
        ? Math.round((results[results.length - 1].totalSale - results[0].totalSale) * 100) / 100
        : 0,
    },
  });
}));

// GET /api/compare/product/:barcode — compare single product across chains
router.get('/product/:barcode', optionalAuth, asyncHandler(async (req, res) => {
  const { barcode } = req.params;
  const { lat, lng } = req.query;

  // Online prices
  const onlinePrices = await prisma.onlinePrice.findMany({
    where: { barcode, inStock: true },
    include: {
      chainAccount: { select: { chainName: true, chainLogoUrl: true, chainWebsite: true } },
    },
    orderBy: { salePrice: 'asc' },
  });

  // Community deals
  const deals = await prisma.deal.findMany({
    where: { barcode, status: 'ACTIVE' },
    include: { photos: { take: 1 } },
  });

  const results = [
    ...onlinePrices.map((p) => ({
      type: 'online',
      id: p.id,
      chainName: p.chainAccount.chainName,
      chainLogo: p.chainAccount.chainLogoUrl,
      chainWebsite: p.chainAccount.chainWebsite,
      productName: p.productName,
      regularPrice: p.regularPrice,
      salePrice: p.salePrice,
      effectivePrice: p.salePrice || p.regularPrice,
      saleType: p.saleType,
      saleEndDate: p.saleEndDate,
      productUrl: p.productUrl,
      inStock: p.inStock,
      scrapedAt: p.scrapedAt,
    })),
    ...deals.map((d) => ({
      type: 'community',
      id: d.id,
      chainName: d.businessName,
      chainLogo: null,
      productName: d.productName || d.title,
      regularPrice: d.regularPrice,
      salePrice: d.salePrice,
      effectivePrice: d.salePrice || d.regularPrice,
      reportCount: d.reportCount,
      isVerified: d.isVerified,
      isOfficial: d.isOfficialDeal,
      distance: (lat && lng && d.businessLat && d.businessLng)
        ? Math.round(haversineDistance(parseFloat(lat), parseFloat(lng), d.businessLat, d.businessLng) * 10) / 10
        : null,
      photo: d.photos[0]?.imageUrl || null,
      endDate: d.endDate,
    })),
  ];

  results.sort((a, b) => (a.effectivePrice || Infinity) - (b.effectivePrice || Infinity));

  res.json({
    barcode,
    results,
    count: results.length,
    bestPrice: results[0]?.effectivePrice || null,
    bestChain: results[0]?.chainName || null,
  });
}));

// GET /api/compare/chains — list all chains with online prices
router.get('/chains', asyncHandler(async (req, res) => {
  const chains = await prisma.chainAccount.findMany({
    where: { status: 'ACTIVE' },
    include: {
      _count: { select: { onlinePrices: true, deals: true } },
    },
  });

  res.json({
    chains: chains.map((c) => ({
      id: c.id,
      chainName: c.chainName,
      chainLogoUrl: c.chainLogoUrl,
      chainWebsite: c.chainWebsite,
      onlinePriceCount: c._count.onlinePrices,
      dealCount: c._count.deals,
      lastSyncAt: c.lastSyncAt,
    })),
  });
}));

module.exports = router;
