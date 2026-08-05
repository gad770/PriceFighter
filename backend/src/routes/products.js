const express = require('express');
const prisma = require('../db');
const { optionalAuth } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../utils/errors');
const { haversineDistance, calculateUnitPrice } = require('../utils/helpers');

const router = express.Router();

// GET /api/products/recent — list recent products (for dashboard)
router.get('/recent', optionalAuth, asyncHandler(async (req, res) => {
  const { limit = 10 } = req.query;
  const limitNum = Math.min(parseInt(limit), 50);

  const products = await prisma.product.findMany({
    include: {
      prices: {
        where: { status: 'VERIFIED' },
        include: { chain: true },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: limitNum,
  });

  const results = products.map((product) => {
    const prices = product.prices.map((p) => ({
      chainId: p.chain.id,
      chainName: p.chain.name,
      regularPrice: p.regularPrice,
      salePrice: p.salePrice,
      effectivePrice: p.salePrice || p.regularPrice,
    }));
    const cheapest = prices.length > 0 ? prices.reduce((min, p) => p.effectivePrice < min.effectivePrice ? p : min) : null;
    return {
      id: product.id,
      barcode: product.barcode,
      name: product.name,
      category: product.category,
      brand: product.brand,
      unitSize: product.unitSize,
      imageUrl: product.imageUrl,
      priceCount: prices.length,
      cheapestPrice: cheapest?.effectivePrice || null,
      cheapestChain: cheapest ? { id: cheapest.chainId, name: cheapest.chainName } : null,
      prices,
    };
  });

  res.json({ products: results });
}));

// GET /api/products/byCategory?category=Dairy&page=1&limit=20
router.get('/byCategory', optionalAuth, asyncHandler(async (req, res) => {
  const { category, page = 1, limit = 20 } = req.query;
  if (!category) throw new AppError('נדרש קטגוריה', 400);

  const pageNum = parseInt(page);
  const limitNum = Math.min(parseInt(limit), 100);

  const products = await prisma.product.findMany({
    where: { category },
    include: {
      prices: {
        where: { status: 'VERIFIED' },
        include: { chain: true },
      },
    },
    orderBy: { name: 'asc' },
    skip: (pageNum - 1) * limitNum,
    take: limitNum,
  });

  const total = await prisma.product.count({ where: { category } });

  const results = products.map((product) => {
    const prices = product.prices.map((p) => ({
      chainId: p.chain.id,
      chainName: p.chain.name,
      regularPrice: p.regularPrice,
      salePrice: p.salePrice,
      effectivePrice: p.salePrice || p.regularPrice,
    }));
    const cheapest = prices.length > 0 ? prices.reduce((min, p) => p.effectivePrice < min.effectivePrice ? p : min) : null;
    return {
      id: product.id,
      barcode: product.barcode,
      name: product.name,
      category: product.category,
      brand: product.brand,
      unitSize: product.unitSize,
      imageUrl: product.imageUrl,
      priceCount: prices.length,
      cheapestPrice: cheapest?.effectivePrice || null,
      cheapestChain: cheapest ? { id: cheapest.chainId, name: cheapest.chainName } : null,
      prices,
    };
  });

  res.json({ products: results, total, page: pageNum, limit: limitNum });
}));

// GET /api/products/search?query=חלב&lat=&lng=&radius=
router.get('/search', optionalAuth, asyncHandler(async (req, res) => {
  const { query, barcode, lat, lng, radius, page = 1, limit = 20 } = req.query;

  if (!query && !barcode) throw new AppError('נדרש חיפוש (טקסט או ברקוד)', 400);

  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);

  const where = {};
  if (barcode) {
    where.barcode = barcode;
  } else {
    where.name = { contains: query, mode: 'insensitive' };
  }

  const products = await prisma.product.findMany({
    where,
    include: {
      prices: {
        where: { status: 'VERIFIED' },
        include: { chain: true },
      },
    },
    skip: (pageNum - 1) * limitNum,
    take: limitNum,
  });

  const userLat = lat ? parseFloat(lat) : null;
  const userLng = lng ? parseFloat(lng) : null;
  const maxRadius = radius ? parseFloat(radius) : null;

  const results = products.map((product) => {
    let prices = product.prices;

    if (userLat && userLng && maxRadius) {
      prices = prices.filter((p) => {
        if (!p.chain.lat || !p.chain.lng) return false;
        const dist = haversineDistance(userLat, userLng, p.chain.lat, p.chain.lng);
        return dist <= maxRadius;
      });
    }

    prices.sort((a, b) => (a.salePrice || a.regularPrice) - (b.salePrice || b.regularPrice));

    const cheapest = prices[0];
    const unitPrice = cheapest ? calculateUnitPrice(cheapest.salePrice || cheapest.regularPrice, product.unitSize) : null;

    return {
      id: product.id,
      name: product.name,
      barcode: product.barcode,
      category: product.category,
      unitSize: product.unitSize,
      brand: product.brand,
      imageUrl: product.imageUrl,
      unitPrice,
      cheapestPrice: cheapest ? (cheapest.salePrice || cheapest.regularPrice) : null,
      cheapestChain: cheapest ? { id: cheapest.chain.id, name: cheapest.chain.name } : null,
      priceCount: prices.length,
      prices: prices.slice(0, 10).map((p) => ({
        priceId: p.id,
        chainId: p.chain.id,
        chainName: p.chain.name,
        regularPrice: p.regularPrice,
        salePrice: p.salePrice,
        saleType: p.saleType,
        saleEndDate: p.saleEndDate,
        verifiedAt: p.verifiedAt,
        distance: userLat && userLng && p.chain.lat && p.chain.lng
          ? Math.round(haversineDistance(userLat, userLng, p.chain.lat, p.chain.lng) * 10) / 10
          : null,
      })),
    };
  });

  res.json({ products: results, page: pageNum, hasMore: results.length === limitNum });
}));

// GET /api/products/:id/prices
router.get('/:id/prices', optionalAuth, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { lat, lng, radius } = req.query;

  const product = await prisma.product.findUnique({ where: { id } });
  if (!product) throw new AppError('מוצר לא נמצא', 404);

  let prices = await prisma.price.findMany({
    where: { productId: id, status: 'VERIFIED' },
    include: { chain: true },
  });

  const userLat = lat ? parseFloat(lat) : null;
  const userLng = lng ? parseFloat(lng) : null;
  const maxRadius = radius ? parseFloat(radius) : null;

  if (userLat && userLng && maxRadius) {
    prices = prices.filter((p) => {
      if (!p.chain.lat || !p.chain.lng) return false;
      return haversineDistance(userLat, userLng, p.chain.lat, p.chain.lng) <= maxRadius;
    });
  }

  prices.sort((a, b) => (a.salePrice || a.regularPrice) - (b.salePrice || b.regularPrice));

  const unitPrice = calculateUnitPrice(
    prices[0] ? (prices[0].salePrice || prices[0].regularPrice) : 0,
    product.unitSize
  );

  res.json({
    product: {
      id: product.id,
      name: product.name,
      barcode: product.barcode,
      category: product.category,
      unitSize: product.unitSize,
      brand: product.brand,
    },
    unitPrice,
    prices: prices.map((p) => ({
      priceId: p.id,
      chainId: p.chain.id,
      chainName: p.chain.name,
      chainAddress: p.chain.address,
      regularPrice: p.regularPrice,
      salePrice: p.salePrice,
      saleType: p.saleType,
      saleEndDate: p.saleEndDate,
      imageUrl: p.imageUrl,
      verifiedAt: p.verifiedAt,
      distance: userLat && userLng && p.chain.lat && p.chain.lng
        ? Math.round(haversineDistance(userLat, userLng, p.chain.lat, p.chain.lng) * 10) / 10
        : null,
    })),
  });
}));

// GET /api/products/smart-search?query=חלב&lat=&lng=&radius=10
router.get('/smart-search', optionalAuth, asyncHandler(async (req, res) => {
  const { query, lat, lng, radius = 10, limit = 20 } = req.query;

  if (!query || query.length < 2) throw new AppError('נדרש חיפוש של לפחות 2 תווים', 400);

  const userLat = lat ? parseFloat(lat) : null;
  const userLng = lng ? parseFloat(lng) : null;
  const maxRadius = parseFloat(radius);
  const limitNum = parseInt(limit);

  // Search products by name
  const products = await prisma.product.findMany({
    where: { name: { contains: query, mode: 'insensitive' } },
    include: {
      prices: {
        where: { status: 'VERIFIED' },
        include: { chain: true },
      },
    },
    take: 50,
  });

  const results = products.map((product) => {
    let prices = product.prices;

    // Calculate distance for each price's chain
    if (userLat && userLng) {
      prices = prices
        .map((p) => {
          let distance = null;
          if (p.chain.lat && p.chain.lng) {
            distance = haversineDistance(userLat, userLng, p.chain.lat, p.chain.lng);
          }
          return { ...p, distance };
        })
        .filter((p) => p.distance !== null && p.distance <= maxRadius);
    }

    // Sort by effective price
    prices.sort((a, b) => (a.salePrice || a.regularPrice) - (b.salePrice || b.regularPrice));

    const cheapest = prices[0];
    const allChainPrices = prices.slice(0, 5).map((p) => ({
      chainId: p.chain.id,
      chainName: p.chain.name,
      chainAddress: p.chain.address,
      regularPrice: p.regularPrice,
      salePrice: p.salePrice,
      effectivePrice: p.salePrice || p.regularPrice,
      distance: p.distance != null ? Math.round(p.distance * 10) / 10 : null,
    }));

    return {
      id: product.id,
      name: product.name,
      barcode: product.barcode,
      category: product.category,
      brand: product.brand,
      unitSize: product.unitSize,
      imageUrl: product.imageUrl,
      priceCount: prices.length,
      cheapestPrice: cheapest ? (cheapest.salePrice || cheapest.regularPrice) : null,
      cheapestChain: cheapest ? { id: cheapest.chain.id, name: cheapest.chain.name, address: cheapest.chain.address } : null,
      cheapestDistance: cheapest?.distance != null ? Math.round(cheapest.distance * 10) / 10 : null,
      prices: allChainPrices,
    };
  });

  // Sort: products with prices first, then by cheapest price
  results.sort((a, b) => {
    if (a.cheapestPrice === null && b.cheapestPrice === null) return 0;
    if (a.cheapestPrice === null) return 1;
    if (b.cheapestPrice === null) return -1;
    return a.cheapestPrice - b.cheapestPrice;
  });

  res.json({ products: results.slice(0, limitNum), total: results.length });
}));

// GET /api/products/cheapest?lat=&lng=&radius=&category=
router.get('/cheapest', optionalAuth, asyncHandler(async (req, res) => {
  const { lat, lng, radius = 5, category, limit = 20 } = req.query;

  if (!lat || !lng) throw new AppError('נדרש מיקום (lat, lng)', 400);

  const userLat = parseFloat(lat);
  const userLng = parseFloat(lng);
  const maxRadius = parseFloat(radius);
  const limitNum = parseInt(limit);

  let prices = await prisma.price.findMany({
    where: {
      status: 'VERIFIED',
      ...(category && { product: { category } }),
    },
    include: { product: true, chain: true },
  });

  // Filter by distance
  prices = prices
    .map((p) => {
      let distance = null;
      if (p.chain.lat && p.chain.lng) {
        distance = haversineDistance(userLat, userLng, p.chain.lat, p.chain.lng);
      }
      return { ...p, distance };
    })
    .filter((p) => p.distance !== null && p.distance <= maxRadius);

  // Group by product, keep cheapest per product
  const byProduct = {};
  for (const p of prices) {
    const effectivePrice = p.salePrice || p.regularPrice;
    if (!byProduct[p.productId] || effectivePrice < byProduct[p.productId].effectivePrice) {
      byProduct[p.productId] = { ...p, effectivePrice };
    }
  }

  const results = Object.values(byProduct)
    .sort((a, b) => a.effectivePrice - b.effectivePrice)
    .slice(0, limitNum);

  res.json({
    products: results.map((p) => ({
      productId: p.product.id,
      productName: p.product.name,
      barcode: p.product.barcode,
      category: p.product.category,
      unitSize: p.product.unitSize,
      brand: p.product.brand,
      regularPrice: p.regularPrice,
      salePrice: p.salePrice,
      saleType: p.saleType,
      effectivePrice: p.effectivePrice,
      chainId: p.chain.id,
      chainName: p.chain.name,
      chainAddress: p.chain.address,
      distance: Math.round(p.distance * 10) / 10,
      imageUrl: p.imageUrl,
      verifiedAt: p.verifiedAt,
    })),
  });
}));

// GET /api/products/categories/list — list all categories with product counts
router.get('/categories/list', optionalAuth, asyncHandler(async (req, res) => {
  const categories = await prisma.product.groupBy({
    by: ['category'],
    _count: { category: true },
    orderBy: { _count: { category: 'desc' } },
  });

  res.json({
    categories: categories.map((c) => ({
      name: c.category,
      count: c._count.category,
    })),
  });
}));

// GET /api/products/chain-summary — product and price counts per chain
router.get('/chain-summary', optionalAuth, asyncHandler(async (req, res) => {
  const chains = await prisma.chain.findMany({
    where: { isOfficial: true },
    select: {
      id: true,
      name: true,
      isVerified: true,
      _count: {
        select: {
          prices: { where: { status: 'VERIFIED' } },
        },
      },
    },
  });

  // Count distinct products per chain
  const result = [];
  for (const chain of chains) {
    const productCount = await prisma.price.findMany({
      where: { chainId: chain.id, status: 'VERIFIED' },
      select: { productId: true },
      distinct: ['productId'],
    });
    result.push({
      id: chain.id,
      name: chain.name,
      productCount: productCount.length,
      priceCount: chain._count.prices,
    });
  }

  // Sort by product count descending
  result.sort((a, b) => b.productCount - a.productCount);

  res.json({ chains: result });
}));

// GET /api/products/compare/:barcode — compare prices by barcode across chains
router.get('/compare/:barcode', optionalAuth, asyncHandler(async (req, res) => {
  const { barcode } = req.params;

  const product = await prisma.product.findUnique({
    where: { barcode },
    include: {
      prices: {
        where: { status: 'VERIFIED' },
        include: { chain: true },
      },
      priceHistory: {
        include: { chain: true },
        orderBy: { recordedAt: 'desc' },
        take: 50,
      },
    },
  });

  if (!product) throw new AppError('מוצר לא נמצא', 404);

  const prices = product.prices.map((p) => ({
    chainId: p.chain.id,
    chainName: p.chain.name,
    regularPrice: p.regularPrice,
    salePrice: p.salePrice,
    saleType: p.saleType,
    saleEndDate: p.saleEndDate,
    effectivePrice: p.salePrice || p.regularPrice,
    verifiedAt: p.verifiedAt,
  }));

  prices.sort((a, b) => a.effectivePrice - b.effectivePrice);

  const lowest = prices[0];
  const highest = prices[prices.length - 1];
  const savings = lowest && highest
    ? { amount: Math.round((highest.effectivePrice - lowest.effectivePrice) * 100) / 100, percent: highest.effectivePrice > 0 ? Math.round((1 - lowest.effectivePrice / highest.effectivePrice) * 100) : 0 }
    : null;

  res.json({
    product: {
      id: product.id,
      barcode: product.barcode,
      name: product.name,
      category: product.category,
      brand: product.brand,
      manufacturer: product.manufacturer,
      unitSize: product.unitSize,
    },
    prices,
    lowestPrice: lowest,
    highestPrice: highest,
    savings,
    priceHistory: product.priceHistory.map((h) => ({
      chainName: h.chain.name,
      regularPrice: h.regularPrice,
      salePrice: h.salePrice,
      recordedAt: h.recordedAt,
    })),
  });
}));

module.exports = router;
