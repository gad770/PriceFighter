const express = require('express');
const prisma = require('../db');
const { auth, optionalAuth } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../utils/errors');
const { haversineDistance } = require('../utils/helpers');

const router = express.Router();

// GET /api/lists — public lists
router.get('/', asyncHandler(async (req, res) => {
  const lists = await prisma.productList.findMany({
    where: { type: { in: ['PUBLIC', 'OFFICIAL'] }, isActive: true },
    include: {
      _count: { select: { items: true } },
      items: { select: { productId: true } },
    },
    orderBy: [{ type: 'desc' }, { createdAt: 'desc' }],
  });

  res.json({
    lists: lists.map((l) => ({
      id: l.id,
      name: l.name,
      description: l.description,
      type: l.type,
      productCount: l._count.items,
    })),
  });
}));

// POST /api/lists — create list
router.post('/', auth, asyncHandler(async (req, res) => {
  const { name, description, type = 'PUBLIC' } = req.body;
  if (!name) throw new AppError('נדרש שם רשימה', 400);

  const list = await prisma.productList.create({
    data: {
      name,
      description,
      type: type === 'PERSONAL' ? 'PERSONAL' : 'PUBLIC',
      createdBy: req.user.id,
    },
  });

  res.status(201).json({ message: 'הרשימה נוצרה', list });
}));

// GET /api/lists/:id — list details + cheapest chain
router.get('/:id', optionalAuth, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { lat, lng } = req.query;

  const list = await prisma.productList.findUnique({
    where: { id },
    include: {
      items: {
        include: {
          product: {
            include: {
              prices: {
                where: { status: 'VERIFIED' },
                include: { chain: true },
              },
            },
          },
        },
      },
    },
  });

  if (!list) throw new AppError('רשימה לא נמצאה', 404);

  // Calculate cheapest chain for entire list
  const chainTotals = {};
  for (const item of list.items) {
    for (const price of item.product.prices) {
      const effective = price.salePrice || price.regularPrice;
      if (!chainTotals[price.chainId]) {
        chainTotals[price.chainId] = {
          chainId: price.chain.id,
          chainName: price.chain.name,
          total: 0,
          productCount: 0,
          distance: null,
        };
      }
      chainTotals[price.chainId].total += effective;
      chainTotals[price.chainId].productCount += 1;

      if (lat && lng && price.chain.lat && price.chain.lng) {
        const dist = haversineDistance(parseFloat(lat), parseFloat(lng), price.chain.lat, price.chain.lng);
        if (!chainTotals[price.chainId].distance || dist < chainTotals[price.chainId].distance) {
          chainTotals[price.chainId].distance = Math.round(dist * 10) / 10;
        }
      }
    }
  }

  const cheapestChains = Object.values(chainTotals)
    .filter((c) => c.productCount === list.items.length) // must have all products
    .sort((a, b) => a.total - b.total);

  res.json({
    id: list.id,
    name: list.name,
    description: list.description,
    type: list.type,
    items: list.items.map((item) => ({
      productId: item.product.id,
      productName: item.product.name,
      unitSize: item.product.unitSize,
      votes: item.votes,
      cheapestPrice: item.product.prices.length > 0
        ? Math.min(...item.product.prices.map((p) => p.salePrice || p.regularPrice))
        : null,
    })),
    cheapestChains: cheapestChains.slice(0, 5),
  });
}));

// POST /api/lists/:id/items — add product to list
router.post('/:id/items', auth, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { productId } = req.body;
  if (!productId) throw new AppError('נדרש productId', 400);

  const item = await prisma.productListItem.create({
    data: { listId: id, productId },
  });

  res.status(201).json({ message: 'המוצר נוסף לרשימה', item });
}));

// POST /api/lists/:id/items/:productId/vote
router.post('/:id/items/:productId/vote', auth, asyncHandler(async (req, res) => {
  const { id, productId } = req.params;

  // Check if already voted
  const existing = await prisma.listVote.findUnique({
    where: { listId_productId_votedBy: { listId: id, productId, votedBy: req.user.id } },
  });
  if (existing) throw new AppError('כבר הצבעת עבור מוצר זה', 400);

  await prisma.$transaction([
    prisma.listVote.create({
      data: { listId: id, productId, votedBy: req.user.id },
    }),
    prisma.productListItem.updateMany({
      where: { listId: id, productId },
      data: { votes: { increment: 1 } },
    }),
  ]);

  res.json({ message: 'ההצבעה נרשמה' });
}));

// GET /api/lists/:id/cheapest
router.get('/:id/cheapest', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { lat, lng } = req.query;

  // Reuse logic from /:id but only return cheapest chains
  const list = await prisma.productList.findUnique({
    where: { id },
    include: {
      items: {
        include: {
          product: {
            include: {
              prices: {
                where: { status: 'VERIFIED' },
                include: { chain: true },
              },
            },
          },
        },
      },
    },
  });

  if (!list) throw new AppError('רשימה לא נמצאה', 404);

  const chainTotals = {};
  for (const item of list.items) {
    for (const price of item.product.prices) {
      const effective = price.salePrice || price.regularPrice;
      if (!chainTotals[price.chainId]) {
        chainTotals[price.chainId] = {
          chainId: price.chain.id,
          chainName: price.chain.name,
          total: 0,
          productCount: 0,
        };
      }
      chainTotals[price.chainId].total += effective;
      chainTotals[price.chainId].productCount += 1;
    }
  }

  const cheapest = Object.values(chainTotals)
    .filter((c) => c.productCount === list.items.length)
    .sort((a, b) => a.total - b.total);

  res.json({ cheapestChains: cheapest });
}));

// POST /api/lists/:id/share — share list with another user
router.post('/:id/share', auth, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { phone } = req.body;
  if (!phone) throw new AppError('נדרש מספר טלפון של המשתמש לשיתוף', 400);

  const targetUser = await prisma.user.findUnique({ where: { phone } });
  if (!targetUser) throw new AppError('משתמש לא נמצא', 404);

  // Create notification
  await prisma.notification.create({
    data: {
      userId: targetUser.id,
      type: 'LIST_SHARED',
      title: 'שיתוף רשימה',
      body: `${req.user.displayName} שיתף איתך רשימת קניות`,
      data: { listId: id, sharedBy: req.user.id },
    },
  });

  res.json({ message: 'הרשימה שותפה' });
}));

module.exports = router;
