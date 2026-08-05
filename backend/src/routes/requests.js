const express = require('express');
const prisma = require('../db');
const { auth, optionalAuth } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../utils/errors');
const { haversineDistance } = require('../utils/helpers');

const router = express.Router();

// ============ LIST REQUESTS ============

// GET /api/requests — list open requests (feed)
router.get('/', optionalAuth, asyncHandler(async (req, res) => {
  const {
    status = 'OPEN',
    category,
    lat,
    lng,
    radius = 50,
    page = 1,
    limit = 20,
    sortBy = 'recent',
  } = req.query;

  const where = {
    status: status === 'ALL' ? undefined : status,
    ...(category && { productCategory: category }),
  };

  // Expire old requests
  await prisma.productRequest.updateMany({
    where: {
      status: 'OPEN',
      expiresAt: { lt: new Date() },
    },
    data: { status: 'EXPIRED' },
  });

  let orderBy = { createdAt: 'desc' };
  if (sortBy === 'urgent') {
    orderBy = { expiresAt: 'asc' };
  } else if (sortBy === 'popular') {
    orderBy = { viewCount: 'desc' };
  } else if (sortBy === 'contributions') {
    orderBy = { contributionCount: 'desc' };
  }

  const requests = await prisma.productRequest.findMany({
    where,
    include: {
      user: { select: { id: true, displayName: true, reputation: true } },
      _count: { select: { contributions: true } },
    },
    orderBy,
    skip: (parseInt(page) - 1) * parseInt(limit),
    take: parseInt(limit),
  });

  let results = requests.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    itemType: r.itemType,
    status: r.status,
    barcode: r.barcode,
    productName: r.productName,
    productBrand: r.productBrand,
    productCategory: r.productCategory,
    targetPrice: r.targetPrice,
    city: r.city,
    radius: r.radius,
    contributionCount: r.contributionCount,
    thankYouCount: r.thankYouCount,
    starRating: r.starRating,
    viewCount: r.viewCount,
    expiresAt: r.expiresAt,
    createdAt: r.createdAt,
    requestedBy: r.user.displayName,
    requesterReputation: r.user.reputation,
    isMine: req.user?.id === r.requestedBy,
  }));

  // Filter by distance if lat/lng provided
  if (lat && lng) {
    const latF = parseFloat(lat);
    const lngF = parseFloat(lng);
    results = results
      .map((r) => {
        // We don't store request lat/lng in the list response for privacy,
        // but we can filter by city or just return all
        return r;
      });
  }

  res.json({
    requests: results,
    page: parseInt(page),
    hasMore: results.length === parseInt(limit),
  });
}));

// GET /api/requests/:id — get request details with contributions
router.get('/:id', optionalAuth, asyncHandler(async (req, res) => {
  const { id } = req.params;

  // Increment view count
  await prisma.productRequest.update({
    where: { id },
    data: { viewCount: { increment: 1 } },
  });

  const request = await prisma.productRequest.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, displayName: true, reputation: true } },
      contributions: {
        include: {
          contributor: { select: { id: true, displayName: true, reputation: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!request) throw new AppError('בקשה לא נמצאה', 404);

  // Check if current user already contributed
  const myContribution = req.user
    ? request.contributions.find((c) => c.contributedBy === req.user.id)
    : null;

  res.json({
    id: request.id,
    title: request.title,
    description: request.description,
    itemType: request.itemType,
    status: request.status,
    barcode: request.barcode,
    productName: request.productName,
    productBrand: request.productBrand,
    productCategory: request.productCategory,
    targetPrice: request.targetPrice,
    lat: request.lat,
    lng: request.lng,
    city: request.city,
    radius: request.radius,
    contributionCount: request.contributionCount,
    thankYouCount: request.thankYouCount,
    starRating: request.starRating,
    viewCount: request.viewCount,
    expiresAt: request.expiresAt,
    fulfilledAt: request.fulfilledAt,
    createdAt: request.createdAt,
    requestedBy: {
      id: request.user.id,
      displayName: request.user.displayName,
      reputation: request.user.reputation,
    },
    isMine: req.user?.id === request.requestedBy,
    hasContributed: !!myContribution,
    contributions: request.contributions.map((c) => ({
      id: c.id,
      chainName: c.chainName,
      businessName: c.businessName,
      productName: c.productName,
      regularPrice: c.regularPrice,
      salePrice: c.salePrice,
      saleType: c.saleType,
      saleEndDate: c.saleEndDate,
      productUrl: c.productUrl,
      imageUrl: c.imageUrl,
      notes: c.notes,
      isThanked: c.isThanked,
      stars: c.stars,
      confirmCount: c.confirmCount,
      createdAt: c.createdAt,
      contributor: {
        id: c.contributor.id,
        displayName: c.contributor.displayName,
        reputation: c.contributor.reputation,
      },
      isMyContribution: req.user?.id === c.contributedBy,
    })),
  });
}));

// ============ CREATE REQUEST ============

// POST /api/requests — create a new help request
router.post('/', auth, asyncHandler(async (req, res) => {
  const {
    title,
    description,
    itemType = 'SINGLE_PRODUCT',
    barcode,
    productName,
    productBrand,
    productCategory,
    listId,
    lat,
    lng,
    city,
    radius = 10,
    targetPrice,
  } = req.body;

  if (!title) {
    throw new AppError('נדרשת כותרת לבקשה', 400);
  }

  // Check for existing open request with same barcode by same user
  if (barcode) {
    const existing = await prisma.productRequest.findFirst({
      where: {
        requestedBy: req.user.id,
        barcode,
        status: { in: ['OPEN', 'PARTIALLY_FULFILLED'] },
      },
    });
    if (existing) {
      return res.status(409).json({
        message: 'כבר יש לך בקשה פתוחה לברקוד זה',
        requestId: existing.id,
      });
    }
  }

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7); // auto-expire after 7 days

  const request = await prisma.productRequest.create({
    data: {
      requestedBy: req.user.id,
      title,
      description: description || null,
      itemType,
      barcode: barcode || null,
      productName: productName || null,
      productBrand: productBrand || null,
      productCategory: productCategory || null,
      listId: listId || null,
      lat: lat ? parseFloat(lat) : null,
      lng: lng ? parseFloat(lng) : null,
      city: city || null,
      radius: parseInt(radius),
      targetPrice: targetPrice ? parseFloat(targetPrice) : null,
      expiresAt,
    },
  });

  // Notify nearby users (in a real system, this would trigger push notifications)
  // For now, just create the request

  res.status(201).json({
    message: 'בקשתך פורסמה! הקהילה תעזור לך למצוא את המחיר הטוב ביותר.',
    request: {
      id: request.id,
      title: request.title,
      status: request.status,
      expiresAt: request.expiresAt,
    },
  });
}));

// PUT /api/requests/:id/cancel — cancel own request
router.put('/:id/cancel', auth, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const request = await prisma.productRequest.findUnique({ where: { id } });
  if (!request) throw new AppError('בקשה לא נמצאה', 404);
  if (request.requestedBy !== req.user.id) {
    throw new AppError('אין הרשאה לבטל בקשה זו', 403);
  }

  await prisma.productRequest.update({
    where: { id },
    data: { status: 'CANCELLED' },
  });

  res.json({ message: 'הבקשה בוטלה' });
}));

// ============ CONTRIBUTE ============

// POST /api/requests/:id/contribute — add a price contribution to a request
router.post('/:id/contribute', auth, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const {
    chainId,
    chainName,
    businessName,
    businessLat,
    businessLng,
    barcode,
    productName,
    regularPrice,
    salePrice,
    saleType,
    saleEndDate,
    productUrl,
    imageUrl,
    notes,
  } = req.body;

  if (!chainName) {
    throw new AppError('נדרש שם רשת/עסק', 400);
  }

  const request = await prisma.productRequest.findUnique({ where: { id } });
  if (!request) throw new AppError('בקשה לא נמצאה', 404);
  if (request.status === 'EXPIRED' || request.status === 'CANCELLED') {
    throw new AppError('בקשה זו כבר לא פעילה', 400);
  }
  if (request.requestedBy === req.user.id) {
    throw new AppError('לא ניתן לענות על בקשה עצמית', 400);
  }

  // Check if already contributed
  const existing = await prisma.requestContribution.findUnique({
    where: { requestId_contributedBy: { requestId: id, contributedBy: req.user.id } },
  });

  if (existing) {
    // Update existing contribution
    const updated = await prisma.requestContribution.update({
      where: { id: existing.id },
      data: {
        chainId: chainId || null,
        chainName,
        businessName: businessName || null,
        businessLat: businessLat ? parseFloat(businessLat) : null,
        businessLng: businessLng ? parseFloat(businessLng) : null,
        barcode: barcode || null,
        productName: productName || null,
        regularPrice: regularPrice ? parseFloat(regularPrice) : null,
        salePrice: salePrice ? parseFloat(salePrice) : null,
        saleType: saleType || null,
        saleEndDate: saleEndDate ? new Date(saleEndDate) : null,
        productUrl: productUrl || null,
        imageUrl: imageUrl || null,
        notes: notes || null,
      },
    });

    return res.json({ message: 'העדכון נשמר!', contribution: updated });
  }

  const contribution = await prisma.requestContribution.create({
    data: {
      requestId: id,
      contributedBy: req.user.id,
      chainId: chainId || null,
      chainName,
      businessName: businessName || null,
      businessLat: businessLat ? parseFloat(businessLat) : null,
      businessLng: businessLng ? parseFloat(businessLng) : null,
      barcode: barcode || null,
      productName: productName || null,
      regularPrice: regularPrice ? parseFloat(regularPrice) : null,
      salePrice: salePrice ? parseFloat(salePrice) : null,
      saleType: saleType || null,
      saleEndDate: saleEndDate ? new Date(saleEndDate) : null,
      productUrl: productUrl || null,
      imageUrl: imageUrl || null,
      notes: notes || null,
    },
  });

  // Update request stats
  const newCount = request.contributionCount + 1;
  const newStatus = newCount >= 1 ? 'PARTIALLY_FULFILLED' : request.status;

  await prisma.productRequest.update({
    where: { id },
    data: {
      contributionCount: { increment: 1 },
      status: newStatus,
    },
  });

  // Award reputation to contributor (+3 points)
  await prisma.user.update({
    where: { id: req.user.id },
    data: { reputation: { increment: 3 } },
  });

  res.status(201).json({
    message: 'תודה רבה על העזרה! +3 נקודות מוניטין 🌟',
    contribution: {
      id: contribution.id,
      chainName: contribution.chainName,
      salePrice: contribution.salePrice,
      regularPrice: contribution.regularPrice,
    },
  });
}));

// POST /api/requests/:id/contributions/:contribId/confirm — confirm a contribution is accurate
router.post('/:id/contributions/:contribId/confirm', auth, asyncHandler(async (req, res) => {
  const { id, contribId } = req.params;

  const contribution = await prisma.requestContribution.findUnique({
    where: { id: contribId },
  });

  if (!contribution) throw new AppError('תרומה לא נמצאה', 404);
  if (contribution.contributedBy === req.user.id) {
    throw new AppError('לא ניתן לאשר את התרומה שלך', 400);
  }

  // Check if already confirmed
  const confirmedBy = contribution.confirmedBy || [];
  if (confirmedBy.includes(req.user.id)) {
    throw new AppError('כבר אישרת תרומה זו', 400);
  }

  confirmedBy.push(req.user.id);

  await prisma.requestContribution.update({
    where: { id: contribId },
    data: {
      confirmCount: { increment: 1 },
      confirmedBy,
    },
  });

  res.json({ message: 'אישרת את המחיר. תודה על האימות!' });
}));

// ============ THANK YOU & STARS ============

// POST /api/requests/:id/contributions/:contribId/thank — thank a contributor + give stars
router.post('/:id/contributions/:contribId/thank', auth, asyncHandler(async (req, res) => {
  const { id, contribId } = req.params;
  const { stars = 5 } = req.body;

  if (stars < 1 || stars > 5) {
    throw new AppError('כוכבים חייבים להיות בין 1 ל-5', 400);
  }

  const request = await prisma.productRequest.findUnique({ where: { id } });
  if (!request) throw new AppError('בקשה לא נמצאה', 404);
  if (request.requestedBy !== req.user.id) {
    throw new AppError('רק מפרסם הבקשה יכול להגיד תודה', 403);
  }

  const contribution = await prisma.requestContribution.findUnique({
    where: { id: contribId },
  });

  if (!contribution) throw new AppError('תרומה לא נמצאה', 404);
  if (contribution.isThanked) {
    throw new AppError('כבר אמרת תודה על תרומה זו', 400);
  }

  // Mark as thanked with stars
  await prisma.requestContribution.update({
    where: { id: contribId },
    data: {
      isThanked: true,
      stars: parseInt(stars),
      thankedAt: new Date(),
    },
  });

  // Update request thank you count and star rating
  const allContributions = await prisma.requestContribution.findMany({
    where: { requestId: id, isThanked: true, stars: { not: null } },
  });

  const avgStars = allContributions.length > 0
    ? allContributions.reduce((sum, c) => sum + c.stars, 0) / allContributions.length
    : parseInt(stars);

  await prisma.productRequest.update({
    where: { id },
    data: {
      thankYouCount: { increment: 1 },
      starRating: Math.round(avgStars * 10) / 10,
    },
  });

  // Award reputation to contributor (+5 for thanked contribution)
  await prisma.user.update({
    where: { id: contribution.contributedBy },
    data: { reputation: { increment: 5 } },
  });

  // Create notification for contributor
  await prisma.notification.create({
    data: {
      userId: contribution.contributedBy,
      type: 'THANK_YOU',
      title: 'קיבלת תודה! 🌟',
      body: `${request.title} — קיבלת ${stars} כוכבים ו-+5 נקודות מוניטין!`,
      data: { requestId: id, stars: parseInt(stars) },
    },
  });

  res.json({
    message: `אמרת תודה עם ${stars} כוכבים! 🌟`,
    stars: parseInt(stars),
  });
}));

// ============ MY REQUESTS & CONTRIBUTIONS ============

// GET /api/requests/my/requests — list my requests
router.get('/my/requests', auth, asyncHandler(async (req, res) => {
  const requests = await prisma.productRequest.findMany({
    where: { requestedBy: req.user.id },
    include: {
      _count: { select: { contributions: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json({
    requests: requests.map((r) => ({
      id: r.id,
      title: r.title,
      status: r.status,
      contributionCount: r.contributionCount,
      thankYouCount: r.thankYouCount,
      starRating: r.starRating,
      expiresAt: r.expiresAt,
      createdAt: r.createdAt,
      unthankedCount: r._count.contributions,
    })),
  });
}));

// GET /api/requests/my/contributions — list my contributions
router.get('/my/contributions', auth, asyncHandler(async (req, res) => {
  const contributions = await prisma.requestContribution.findMany({
    where: { contributedBy: req.user.id },
    include: {
      request: {
        select: {
          id: true,
          title: true,
          status: true,
          requestedBy: true,
          user: { select: { displayName: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json({
    contributions: contributions.map((c) => ({
      id: c.id,
      requestId: c.request.id,
      requestTitle: c.request.title,
      requestStatus: c.request.status,
      requestedBy: c.request.user.displayName,
      chainName: c.chainName,
      regularPrice: c.regularPrice,
      salePrice: c.salePrice,
      isThanked: c.isThanked,
      stars: c.stars,
      confirmCount: c.confirmCount,
      createdAt: c.createdAt,
    })),
  });
}));

// GET /api/requests/my/thanks — list thanks I received
router.get('/my/thanks', auth, asyncHandler(async (req, res) => {
  const thanked = await prisma.requestContribution.findMany({
    where: {
      contributedBy: req.user.id,
      isThanked: true,
    },
    include: {
      request: {
        select: {
          id: true,
          title: true,
          user: { select: { displayName: true } },
        },
      },
    },
    orderBy: { thankedAt: 'desc' },
  });

  const totalStars = thanked.reduce((sum, c) => sum + (c.stars || 0), 0);
  const avgStars = thanked.length > 0 ? totalStars / thanked.length : 0;

  res.json({
    totalThanks: thanked.length,
    totalStars,
    averageStars: Math.round(avgStars * 10) / 10,
    thanks: thanked.map((c) => ({
      id: c.id,
      requestTitle: c.request.title,
      thankedBy: c.request.user.displayName,
      stars: c.stars,
      thankedAt: c.thankedAt,
    })),
  });
}));

// ============ STATS / LEADERBOARD ============

// GET /api/requests/stats — community help stats
router.get('/stats/overview', optionalAuth, asyncHandler(async (req, res) => {
  const [openCount, fulfilledCount, totalContributions, totalThanks] = await Promise.all([
    prisma.productRequest.count({ where: { status: 'OPEN' } }),
    prisma.productRequest.count({ where: { status: 'FULFILLED' } }),
    prisma.requestContribution.count(),
    prisma.requestContribution.count({ where: { isThanked: true } }),
  ]);

  // Top contributors (most thanked)
  const topContributors = await prisma.requestContribution.groupBy({
    by: ['contributedBy'],
    where: { isThanked: true },
    _count: { isThanked: true },
    _avg: { stars: true },
    orderBy: { _count: { isThanked: 'desc' } },
    take: 10,
  });

  const contributorIds = topContributors.map((c) => c.contributedBy);
  const users = await prisma.user.findMany({
    where: { id: { in: contributorIds } },
    select: { id: true, displayName: true, reputation: true },
  });

  const userMap = new Map(users.map((u) => [u.id, u]));

  res.json({
    openRequests: openCount,
    fulfilledRequests: fulfilledCount,
    totalContributions,
    totalThanks,
    topContributors: topContributors.map((c) => ({
      ...userMap.get(c.contributedBy),
      thanksCount: c._count.isThanked,
      averageStars: Math.round((c._avg.stars || 0) * 10) / 10,
    })),
  });
}));

module.exports = router;
