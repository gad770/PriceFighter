const express = require('express');
const prisma = require('../db');
const { optionalAuth } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../utils/errors');
const { haversineDistance, calculateSmartScore } = require('../utils/helpers');

const router = express.Router();

// GET /api/nav/cheapest?product=X&lat=Y&lng=Z&radius=R
router.get('/cheapest', optionalAuth, asyncHandler(async (req, res) => {
  const { product, lat, lng, radius = 10 } = req.query;

  if (!product || !lat || !lng) throw new AppError('נדרשים: product, lat, lng', 400);

  const userLat = parseFloat(lat);
  const userLng = parseFloat(lng);
  const maxRadius = parseFloat(radius);

  // Search by product name or barcode
  const products = await prisma.product.findMany({
    where: {
      OR: [
        { barcode: product },
        { name: { contains: product, mode: 'insensitive' } },
      ],
    },
    include: {
      prices: {
        where: { status: 'VERIFIED', expiresAt: { gt: new Date() } },
        include: { chain: true },
      },
    },
  });

  if (products.length === 0) {
    return res.json({ product: null, prices: [], message: 'מוצר לא נמצא. היה הראשון לדווח!' });
  }

  const allPrices = [];
  for (const prod of products) {
    for (const p of prod.prices) {
      if (!p.chain.lat || !p.chain.lng) continue;
      const distance = haversineDistance(userLat, userLng, p.chain.lat, p.chain.lng);
      if (distance > maxRadius) continue;

      const effectivePrice = p.salePrice || p.regularPrice;
      allPrices.push({
        productId: prod.id,
        productName: prod.name,
        barcode: prod.barcode,
        unitSize: prod.unitSize,
        regularPrice: p.regularPrice,
        salePrice: p.salePrice,
        saleType: p.saleType,
        effectivePrice,
        chainId: p.chain.id,
        chainName: p.chain.name,
        chainAddress: p.chain.address,
        chainLat: p.chain.lat,
        chainLng: p.chain.lng,
        distance: Math.round(distance * 10) / 10,
        smartScore: Math.round(calculateSmartScore(effectivePrice, distance) * 100) / 100,
        imageUrl: p.imageUrl,
        verifiedAt: p.verifiedAt,
      });
    }
  }

  allPrices.sort((a, b) => a.smartScore - b.smartScore);

  // Calculate average for comparison
  const avgPrice = allPrices.length > 0
    ? allPrices.reduce((sum, p) => sum + p.effectivePrice, 0) / allPrices.length
    : null;

  res.json({
    product: products[0] ? { id: products[0].id, name: products[0].name, barcode: products[0].barcode } : null,
    averagePrice: avgPrice ? Math.round(avgPrice * 100) / 100 : null,
    prices: allPrices,
  });
}));

// GET /api/nav/route?products=A,B,C&lat=Y&lng=Z
router.get('/route', optionalAuth, asyncHandler(async (req, res) => {
  const { products, lat, lng, radius = 10 } = req.query;

  if (!products || !lat || !lng) throw new AppError('נדרשים: products, lat, lng', 400);

  const productIds = products.split(',').map((s) => s.trim());
  const userLat = parseFloat(lat);
  const userLng = parseFloat(lng);
  const maxRadius = parseFloat(radius);

  // Get prices for all requested products
  const prices = await prisma.price.findMany({
    where: {
      productId: { in: productIds },
      status: 'VERIFIED',
      expiresAt: { gt: new Date() },
    },
    include: { product: true, chain: true },
  });

  // Group by chain
  const chainTotals = {};
  for (const p of prices) {
    if (!p.chain.lat || !p.chain.lng) continue;
    const distance = haversineDistance(userLat, userLng, p.chain.lat, p.chain.lng);
    if (distance > maxRadius) continue;

    if (!chainTotals[p.chainId]) {
      chainTotals[p.chainId] = {
        chainId: p.chain.id,
        chainName: p.chain.name,
        chainAddress: p.chain.address,
        distance: Math.round(distance * 10) / 10,
        total: 0,
        products: [],
      };
    }
    const effective = p.salePrice || p.regularPrice;
    chainTotals[p.chainId].total += effective;
    chainTotals[p.chainId].products.push({
      productId: p.product.id,
      productName: p.product.name,
      regularPrice: p.regularPrice,
      salePrice: p.salePrice,
      effectivePrice: effective,
    });
  }

  // Only chains that have all requested products
  const completeChains = Object.values(chainTotals)
    .filter((c) => c.products.length === productIds.length)
    .sort((a, b) => a.total - b.total);

  // Also suggest split option (buy different products at different chains)
  const cheapestPerProduct = {};
  for (const p of prices) {
    if (!p.chain.lat || !p.chain.lng) continue;
    const distance = haversineDistance(userLat, userLng, p.chain.lat, p.chain.lng);
    if (distance > maxRadius) continue;
    const effective = p.salePrice || p.regularPrice;
    if (!cheapestPerProduct[p.productId] || effective < cheapestPerProduct[p.productId].price) {
      cheapestPerProduct[p.productId] = {
        productId: p.productId,
        productName: p.product.name,
        price: effective,
        chainId: p.chain.id,
        chainName: p.chain.name,
        distance: Math.round(distance * 10) / 10,
      };
    }
  }

  const splitTotal = Object.values(cheapestPerProduct).reduce((sum, p) => sum + p.price, 0);
  const splitChains = new Set(Object.values(cheapestPerProduct).map((p) => p.chainId));

  res.json({
    singleStore: completeChains.slice(0, 5),
    splitOption: {
      total: Math.round(splitTotal * 100) / 100,
      storeCount: splitChains.size,
      products: Object.values(cheapestPerProduct),
    },
  });
}));

// GET /api/nav/scan/:barcode?lat=Y&lng=Z
router.get('/scan/:barcode', optionalAuth, asyncHandler(async (req, res) => {
  const { barcode } = req.params;
  const { lat, lng, radius = 10 } = req.query;

  if (!lat || !lng) throw new AppError('נדרש מיקום (lat, lng)', 400);

  const userLat = parseFloat(lat);
  const userLng = parseFloat(lng);
  const maxRadius = parseFloat(radius);

  const product = await prisma.product.findUnique({
    where: { barcode },
    include: {
      prices: {
        where: { status: 'VERIFIED', expiresAt: { gt: new Date() } },
        include: { chain: true },
      },
    },
  });

  if (!product) {
    return res.json({
      found: false,
      message: 'מוצר לא נמצא במאגר. הוסף מחיר ידנית!',
    });
  }

  const prices = product.prices
    .map((p) => {
      if (!p.chain.lat || !p.chain.lng) return null;
      const distance = haversineDistance(userLat, userLng, p.chain.lat, p.chain.lng);
      if (distance > maxRadius) return null;

      return {
        priceId: p.id,
        regularPrice: p.regularPrice,
        salePrice: p.salePrice,
        effectivePrice: p.salePrice || p.regularPrice,
        chainId: p.chain.id,
        chainName: p.chain.name,
        chainAddress: p.chain.address,
        distance: Math.round(distance * 10) / 10,
        verifiedAt: p.verifiedAt,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.effectivePrice - b.effectivePrice);

  res.json({
    found: true,
    product: {
      id: product.id,
      name: product.name,
      barcode: product.barcode,
      category: product.category,
      unitSize: product.unitSize,
    },
    prices,
    cheapest: prices[0] || null,
  });
}));

// GET /api/nav/unitprice?product=X
router.get('/unitprice', asyncHandler(async (req, res) => {
  const { product } = req.query;
  if (!product) throw new AppError('נדרש מזהה מוצר', 400);

  const products = await prisma.product.findMany({
    where: {
      OR: [
        { id: product },
        { name: { contains: product, mode: 'insensitive' } },
      ],
    },
    include: {
      prices: {
        where: { status: 'VERIFIED' },
      },
    },
  });

  const results = products.map((p) => {
    const cheapest = p.prices.length > 0
      ? Math.min(...p.prices.map((pr) => pr.salePrice || pr.regularPrice))
      : null;

    return {
      id: p.id,
      name: p.name,
      unitSize: p.unitSize,
      cheapestPrice: cheapest,
      unitPrice: cheapest ? calculateUnitPrice(cheapest, p.unitSize) : null,
    };
  });

  results.sort((a, b) => (a.unitPrice?.price || Infinity) - (b.unitPrice?.price || Infinity));

  res.json({ products: results });
}));

module.exports = router;
