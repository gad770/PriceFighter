const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const prisma = require('../db');
const { auth, optionalAuth, requireRole } = require('../middleware/auth');
const { priceUploadLimiter } = require('../middleware/rateLimiter');
const { asyncHandler, AppError } = require('../utils/errors');
const { haversineDistance, textSimilarity, normalizeText } = require('../utils/helpers');

const router = express.Router();

// Multer for deal photos (multiple)
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '..', '..', 'uploads', 'deals');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `deal_${Date.now()}_${Math.random().toString(36).slice(2)}${ext}`);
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

// ============ DEDUPLICATION LOGIC ============

async function findDuplicateDeal(dealData) {
  const { businessName, title, description, businessLat, businessLng, barcode } = dealData;

  // If barcode provided, first check exact barcode match at same business
  if (barcode) {
    const barcodeMatches = await prisma.deal.findMany({
      where: {
        status: { in: ['PENDING', 'ACTIVE'] },
        barcode,
        businessName: { contains: businessName, mode: 'insensitive' },
      },
      include: { photos: true, reports: true },
    });
    if (barcodeMatches.length > 0) return barcodeMatches[0];
  }

  // Find active deals with same business name
  const candidates = await prisma.deal.findMany({
    where: {
      status: { in: ['PENDING', 'ACTIVE'] },
      businessName: { contains: businessName, mode: 'insensitive' },
    },
    include: { photos: true, reports: true },
  });

  for (const candidate of candidates) {
    // Check distance (same business location within 100m)
    if (businessLat && businessLng && candidate.businessLat && candidate.businessLng) {
      const dist = haversineDistance(businessLat, businessLng, candidate.businessLat, candidate.businessLng);
      if (dist > 0.1) continue; // skip if > 100m apart
    }

    // Check barcode match
    if (barcode && candidate.barcode && barcode === candidate.barcode) {
      return candidate;
    }

    // Check title similarity
    const titleSim = textSimilarity(title, candidate.title);
    const descSim = textSimilarity(description || '', candidate.description || '');

    // If title is very similar (>60%) or both title and description are somewhat similar
    if (titleSim > 0.6 || (titleSim > 0.3 && descSim > 0.3)) {
      return candidate;
    }
  }

  return null;
}

// ============ ROUTES ============

// GET /api/deals — feed of all deals
router.get('/', optionalAuth, asyncHandler(async (req, res) => {
  const {
    lat, lng, radius = 25, category, dealType, source,
    sort = 'recent', page = 1, limit = 20, hot,
  } = req.query;

  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);

  const where = {
    status: { in: ['ACTIVE', 'PENDING'] },
    ...(category && { category }),
    ...(dealType && { dealType }),
    ...(source && { source }),
    ...(hot === 'true' && { isHot: true }),
  };

  let deals = await prisma.deal.findMany({
    where,
    include: {
      photos: { take: 3, orderBy: { createdAt: 'asc' } },
      _count: { select: { reports: true } },
      user: { select: { displayName: true } },
    },
    orderBy: sort === 'hot' ? { reportCount: 'desc' } : sort === 'likes' ? { likeCount: 'desc' } : { createdAt: 'desc' },
    skip: (pageNum - 1) * limitNum,
    take: limitNum,
  });

  // Add distance if location provided
  if (lat && lng) {
    const userLat = parseFloat(lat);
    const userLng = parseFloat(lng);
    const maxRadius = parseFloat(radius);

    deals = deals
      .map((d) => {
        let distance = null;
        if (d.businessLat && d.businessLng) {
          distance = haversineDistance(userLat, userLng, d.businessLat, d.businessLng);
        }
        return { ...d, distance };
      })
      .filter((d) => d.distance === null || d.distance <= maxRadius)
      .sort((a, b) => {
        if (sort === 'distance') return (a.distance || Infinity) - (b.distance || Infinity);
        if (sort === 'hot') return b.reportCount - a.reportCount;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
  }

  res.json({
    deals: deals.map((d) => ({
      id: d.id,
      title: d.title,
      description: d.description,
      dealType: d.dealType,
      category: d.category,
      businessName: d.businessName,
      businessAddress: d.businessAddress,
      businessLat: d.businessLat,
      businessLng: d.businessLng,
      openingHours: d.openingHours,
      regularPrice: d.regularPrice,
      salePrice: d.salePrice,
      discountPercent: d.discountPercent,
      endDate: d.endDate,
      reportCount: d.reportCount,
      isHot: d.isHot,
      isVerified: d.isVerified,
      source: d.source,
      sourceUrl: d.sourceUrl,
      viewCount: d.viewCount,
      likeCount: d.likeCount,
      distance: d.distance ? Math.round(d.distance * 10) / 10 : null,
      uploadedBy: d.user?.displayName || 'אנונימי',
      createdAt: d.createdAt,
      photos: d.photos.map((p) => ({ id: p.id, url: p.imageUrl, caption: p.caption })),
    })),
    page: pageNum,
    hasMore: deals.length === limitNum,
  });
}));

// GET /api/deals/:id — deal details
router.get('/:id', optionalAuth, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const deal = await prisma.deal.findUnique({
    where: { id },
    include: {
      photos: true,
      reports: { include: { user: { select: { displayName: true } } } },
      user: { select: { displayName: true } },
      mergedDeals: { select: { id: true, title: true, createdAt: true } },
    },
  });

  if (!deal) throw new AppError('מבצע לא נמצא', 404);

  // Increment view count
  await prisma.deal.update({
    where: { id },
    data: { viewCount: { increment: 1 } },
  });

  res.json({
    id: deal.id,
    title: deal.title,
    description: deal.description,
    dealType: deal.dealType,
    category: deal.category,
    business: {
      id: deal.businessId,
      name: deal.businessName,
      address: deal.businessAddress,
      lat: deal.businessLat,
      lng: deal.businessLng,
      phone: deal.businessPhone,
      website: deal.businessWebsite,
      openingHours: deal.openingHours,
    },
    regularPrice: deal.regularPrice,
    salePrice: deal.salePrice,
    discountPercent: deal.discountPercent,
    barcode: deal.barcode,
    productName: deal.productName,
    productBrand: deal.productBrand,
    productUnit: deal.productUnit,
    startDate: deal.startDate,
    endDate: deal.endDate,
    expiresAt: deal.expiresAt,
    reportCount: deal.reportCount,
    isHot: deal.isHot,
    isVerified: deal.isVerified,
    status: deal.status,
    source: deal.source,
    sourceUrl: deal.sourceUrl,
    sourceText: deal.sourceText,
    viewCount: deal.viewCount,
    likeCount: deal.likeCount,
    uploadedBy: deal.user?.displayName || 'אנונימי',
    createdAt: deal.createdAt,
    photos: deal.photos.map((p) => ({ id: p.id, url: p.imageUrl, caption: p.caption })),
    reporters: deal.reports.map((r) => ({
      userId: r.userId,
      displayName: r.user?.displayName || 'אנונימי',
      comment: r.comment,
      createdAt: r.createdAt,
    })),
    mergedDeals: deal.mergedDeals,
  });
}));

// POST /api/deals — upload new deal (with dedup)
router.post('/', auth, priceUploadLimiter, upload.array('photos', 5), asyncHandler(async (req, res) => {
  const {
    title, description, dealType, category,
    businessName, businessAddress, businessLat, businessLng,
    businessPhone, businessWebsite, openingHours,
    regularPrice, salePrice, discountPercent,
    startDate, endDate,
    barcode, productName, productBrand, productUnit,
  } = req.body;

  if (!title || !businessName) {
    throw new AppError('נדרשים: כותרת המבצע ושם העסק', 400);
  }

  if (!req.files || req.files.length === 0) {
    throw new AppError('נדרשת לפחות תמונה אחת של המבצע', 400);
  }

  const dealData = {
    title,
    description: description || null,
    dealType: dealType || 'SALE',
    category: category || 'general',
    businessName,
    businessAddress: businessAddress || null,
    businessLat: businessLat ? parseFloat(businessLat) : null,
    businessLng: businessLng ? parseFloat(businessLng) : null,
    businessPhone: businessPhone || null,
    businessWebsite: businessWebsite || null,
    openingHours: openingHours ? JSON.parse(openingHours) : null,
    regularPrice: regularPrice ? parseFloat(regularPrice) : null,
    salePrice: salePrice ? parseFloat(salePrice) : null,
    discountPercent: discountPercent ? parseInt(discountPercent) : null,
    startDate: startDate ? new Date(startDate) : null,
    endDate: endDate ? new Date(endDate) : null,
    barcode: barcode || null,
    productName: productName || null,
    productBrand: productBrand || null,
    productUnit: productUnit || null,
  };

  // Check for duplicate
  const duplicate = await findDuplicateDeal(dealData);

  if (duplicate) {
    // Merge: add this user as a reporter of the existing deal
    const existingReport = await prisma.dealReport.findUnique({
      where: { dealId_userId: { dealId: duplicate.id, userId: req.user.id } },
    });

    if (existingReport) {
      throw new AppError('כבר דיווחת על מבצע זה', 400);
    }

    // Add report
    await prisma.dealReport.create({
      data: {
        dealId: duplicate.id,
        userId: req.user.id,
        comment: description || null,
      },
    });

    // Increment report count
    const updated = await prisma.deal.update({
      where: { id: duplicate.id },
      data: {
        reportCount: { increment: 1 },
        isHot: { set: true }, // mark as hot if multiple reports
      },
    });

    // Add new photos to existing deal
    for (const file of req.files) {
      const imageUrl = `/uploads/deals/${file.filename}`;
      await prisma.dealPhoto.create({
        data: {
          dealId: duplicate.id,
          imageUrl,
          uploadedBy: req.user.id,
        },
      });
    }

    // If new deal has more info, update the original
    const updateData = {};
    if (!duplicate.businessAddress && dealData.businessAddress) updateData.businessAddress = dealData.businessAddress;
    if (!duplicate.businessLat && dealData.businessLat) updateData.businessLat = dealData.businessLat;
    if (!duplicate.businessLng && dealData.businessLng) updateData.businessLng = dealData.businessLng;
    if (!duplicate.businessPhone && dealData.businessPhone) updateData.businessPhone = dealData.businessPhone;
    if (!duplicate.openingHours && dealData.openingHours) updateData.openingHours = dealData.openingHours;
    if (!duplicate.regularPrice && dealData.regularPrice) updateData.regularPrice = dealData.regularPrice;
    if (!duplicate.salePrice && dealData.salePrice) updateData.salePrice = dealData.salePrice;
    if (!duplicate.endDate && dealData.endDate) updateData.endDate = dealData.endDate;

    if (Object.keys(updateData).length > 0) {
      await prisma.deal.update({
        where: { id: duplicate.id },
        data: updateData,
      });
    }

    // Auto-verify if enough reports
    if (updated.reportCount >= 3 && !updated.isVerified) {
      await prisma.deal.update({
        where: { id: duplicate.id },
        data: { isVerified: true, status: 'ACTIVE' },
      });
    }

    return res.json({
      message: 'המבצע כבר דווח! דיווחך נוסף והמידע הועשר.',
      dealId: duplicate.id,
      isDuplicate: true,
      reportCount: updated.reportCount,
    });
  }

  // No duplicate — create new deal
  const deal = await prisma.deal.create({
    data: {
      ...dealData,
      uploadedBy: req.user.id,
      status: 'ACTIVE',
      expiresAt: dealData.endDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  // Add photos
  for (const file of req.files) {
    const imageUrl = `/uploads/deals/${file.filename}`;
    await prisma.dealPhoto.create({
      data: {
        dealId: deal.id,
        imageUrl,
        uploadedBy: req.user.id,
      },
    });
  }

  // Create or update business record
  if (dealData.businessLat && dealData.businessLng) {
    const existingBusiness = await prisma.business.findFirst({
      where: {
        name: { contains: businessName, mode: 'insensitive' },
        lat: { not: null },
        lng: { not: null },
      },
    });

    if (existingBusiness) {
      // Link deal to existing business
      await prisma.deal.update({
        where: { id: deal.id },
        data: { businessId: existingBusiness.id },
      });
    } else {
      // Create new business
      const business = await prisma.business.create({
        data: {
          name: businessName,
          address: dealData.businessAddress,
          lat: dealData.businessLat,
          lng: dealData.businessLng,
          phone: dealData.businessPhone,
          website: dealData.businessWebsite,
          openingHours: dealData.openingHours,
        },
      });
      await prisma.deal.update({
        where: { id: deal.id },
        data: { businessId: business.id },
      });
    }
  }

  res.status(201).json({
    message: 'המבצע פורסם בהצלחה!',
    dealId: deal.id,
    isDuplicate: false,
  });
}));

// POST /api/deals/:id/report — "I saw this deal too" (report same deal)
router.post('/:id/report', auth, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { comment } = req.body;

  const deal = await prisma.deal.findUnique({ where: { id } });
  if (!deal) throw new AppError('מבצע לא נמצא', 404);
  if (deal.status === 'EXPIRED' || deal.status === 'MERGED') {
    throw new AppError('לא ניתן לדווח על מבצע שפג תוקפו', 400);
  }

  const existing = await prisma.dealReport.findUnique({
    where: { dealId_userId: { dealId: id, userId: req.user.id } },
  });
  if (existing) throw new AppError('כבר דיווחת על מבצע זה', 400);

  await prisma.dealReport.create({
    data: { dealId: id, userId: req.user.id, comment: comment || null },
  });

  const updated = await prisma.deal.update({
    where: { id },
    data: {
      reportCount: { increment: 1 },
      isHot: { set: true },
    },
  });

  // Auto-verify at 3 reports
  if (updated.reportCount >= 3 && !updated.isVerified) {
    await prisma.deal.update({
      where: { id },
      data: { isVerified: true, status: 'ACTIVE' },
    });
  }

  res.json({
    message: 'תודה על הדיווח!',
    reportCount: updated.reportCount,
    isVerified: updated.reportCount >= 3,
  });
}));

// POST /api/deals/:id/like
router.post('/:id/like', auth, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const deal = await prisma.deal.findUnique({ where: { id } });
  if (!deal) throw new AppError('מבצע לא נמצא', 404);

  await prisma.deal.update({
    where: { id },
    data: { likeCount: { increment: 1 } },
  });

  res.json({ message: 'אהבת!', likeCount: deal.likeCount + 1 });
}));

// POST /api/deals/:id/photos — add more photos
router.post('/:id/photos', auth, upload.array('photos', 5), asyncHandler(async (req, res) => {
  const { id } = req.params;

  const deal = await prisma.deal.findUnique({ where: { id } });
  if (!deal) throw new AppError('מבצע לא נמצא', 404);

  if (!req.files || req.files.length === 0) {
    throw new AppError('נדרשות תמונות', 400);
  }

  const photos = [];
  for (const file of req.files) {
    const imageUrl = `/uploads/deals/${file.filename}`;
    const photo = await prisma.dealPhoto.create({
      data: { dealId: id, imageUrl, uploadedBy: req.user.id },
    });
    photos.push({ id: photo.id, url: photo.imageUrl });
  }

  res.status(201).json({ message: 'התמונות נוספו', photos });
}));

// GET /api/deals/businesses/search — auto-complete business
router.get('/businesses/search', asyncHandler(async (req, res) => {
  const { q, lat, lng } = req.query;

  if (!q || q.length < 2) {
    return res.json({ businesses: [] });
  }

  // Search local business database
  let businesses = await prisma.business.findMany({
    where: {
      name: { contains: q, mode: 'insensitive' },
    },
    include: {
      _count: { select: { deals: { where: { status: 'ACTIVE' } } } },
    },
    take: 10,
  });

  // If location provided, sort by distance
  if (lat && lng) {
    const userLat = parseFloat(lat);
    const userLng = parseFloat(lng);
    businesses = businesses
      .map((b) => {
        let distance = null;
        if (b.lat && b.lng) {
          distance = haversineDistance(userLat, userLng, b.lat, b.lng);
        }
        return { ...b, distance };
      })
      .sort((a, b) => (a.distance || Infinity) - (b.distance || Infinity));
  }

  res.json({
    businesses: businesses.map((b) => ({
      id: b.id,
      name: b.name,
      address: b.address,
      lat: b.lat,
      lng: b.lng,
      phone: b.phone,
      website: b.website,
      openingHours: b.openingHours,
      activeDeals: b._count.deals,
      distance: b.distance ? Math.round(b.distance * 10) / 10 : null,
    })),
  });
}));

// POST /api/deals/businesses — create/update business (auto-complete data)
router.post('/businesses', auth, asyncHandler(async (req, res) => {
  const {
    name, address, lat, lng, phone, website, openingHours, googlePlaceId,
  } = req.body;

  if (!name) throw new AppError('נדרש שם עסק', 400);

  // Check if business already exists (by name + approximate location)
  let business = null;
  if (googlePlaceId) {
    business = await prisma.business.findUnique({ where: { googlePlaceId } });
  }
  if (!business && lat && lng) {
    const candidates = await prisma.business.findMany({
      where: { name: { contains: name, mode: 'insensitive' } },
    });
    business = candidates.find((b) => {
      if (!b.lat || !b.lng) return false;
      return haversineDistance(parseFloat(lat), parseFloat(lng), b.lat, b.lng) < 0.1;
    });
  }

  if (business) {
    // Update with new info
    business = await prisma.business.update({
      where: { id: business.id },
      data: {
        ...(address && !business.address && { address }),
        ...(lat && !business.lat && { lat: parseFloat(lat) }),
        ...(lng && !business.lng && { lng: parseFloat(lng) }),
        ...(phone && !business.phone && { phone }),
        ...(website && !business.website && { website }),
        ...(openingHours && !business.openingHours && { openingHours }),
        ...(googlePlaceId && !business.googlePlaceId && { googlePlaceId }),
      },
    });
  } else {
    business = await prisma.business.create({
      data: {
        name,
        address: address || null,
        lat: lat ? parseFloat(lat) : null,
        lng: lng ? parseFloat(lng) : null,
        phone: phone || null,
        website: website || null,
        openingHours: openingHours || null,
        googlePlaceId: googlePlaceId || null,
      },
    });
  }

  res.json({ business });
}));

// GET /api/deals/nearby?lat=&lng=&radius=
router.get('/nearby/all', optionalAuth, asyncHandler(async (req, res) => {
  const { lat, lng, radius = 10, limit = 30 } = req.query;

  if (!lat || !lng) throw new AppError('נדרש מיקום (lat, lng)', 400);

  const userLat = parseFloat(lat);
  const userLng = parseFloat(lng);
  const maxRadius = parseFloat(radius);

  const deals = await prisma.deal.findMany({
    where: {
      status: 'ACTIVE',
      businessLat: { not: null },
      businessLng: { not: null },
    },
    include: {
      photos: { take: 1 },
      _count: { select: { reports: true } },
    },
  });

  const nearby = deals
    .map((d) => {
      const distance = haversineDistance(userLat, userLng, d.businessLat, d.businessLng);
      return { ...d, distance };
    })
    .filter((d) => d.distance <= maxRadius)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, parseInt(limit));

  res.json({
    deals: nearby.map((d) => ({
      id: d.id,
      title: d.title,
      businessName: d.businessName,
      businessAddress: d.businessAddress,
      businessLat: d.businessLat,
      businessLng: d.businessLng,
      salePrice: d.salePrice,
      discountPercent: d.discountPercent,
      reportCount: d.reportCount,
      isHot: d.isHot,
      distance: Math.round(d.distance * 10) / 10,
      photo: d.photos[0]?.imageUrl || null,
      endDate: d.endDate,
    })),
  });
}));

// GET /api/deals/barcode/:barcode — lookup deals by barcode
router.get('/barcode/:barcode', optionalAuth, asyncHandler(async (req, res) => {
  const { barcode } = req.params;
  const { lat, lng } = req.query;

  const deals = await prisma.deal.findMany({
    where: {
      barcode,
      status: { in: ['ACTIVE', 'PENDING'] },
    },
    include: {
      photos: { take: 1 },
      _count: { select: { reports: true } },
    },
    orderBy: { salePrice: 'asc' },
  });

  // Also look up online prices for this barcode
  const onlinePrices = await prisma.onlinePrice.findMany({
    where: { barcode },
    include: {
      chainAccount: { select: { chainName: true, chainLogoUrl: true } },
    },
    orderBy: { salePrice: 'asc' },
  });

  let results = [
    ...deals.map((d) => ({
      type: 'community_deal',
      id: d.id,
      title: d.title,
      businessName: d.businessName,
      regularPrice: d.regularPrice,
      salePrice: d.salePrice,
      discountPercent: d.discountPercent,
      reportCount: d.reportCount,
      isVerified: d.isVerified,
      endDate: d.endDate,
      photo: d.photos[0]?.imageUrl || null,
      distance: (lat && lng && d.businessLat && d.businessLng)
        ? Math.round(haversineDistance(parseFloat(lat), parseFloat(lng), d.businessLat, d.businessLng) * 10) / 10
        : null,
    })),
    ...onlinePrices.map((p) => ({
      type: 'online_price',
      id: p.id,
      chainName: p.chainAccount.chainName,
      chainLogo: p.chainAccount.chainLogoUrl,
      productName: p.productName,
      regularPrice: p.regularPrice,
      salePrice: p.salePrice,
      saleType: p.saleType,
      saleEndDate: p.saleEndDate,
      productUrl: p.productUrl,
      inStock: p.inStock,
      scrapedAt: p.scrapedAt,
    })),
  ];

  // Sort by best price
  results.sort((a, b) => {
    const priceA = a.salePrice || a.regularPrice || Infinity;
    const priceB = b.salePrice || b.regularPrice || Infinity;
    return priceA - priceB;
  });

  res.json({ barcode, results, count: results.length });
}));

// PUT /api/deals/:id/expire — mark deal as expired
router.put('/:id/expire', auth, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const deal = await prisma.deal.findUnique({ where: { id } });
  if (!deal) throw new AppError('מבצע לא נמצא', 404);

  // Only uploader or moderator can expire
  if (deal.uploadedBy !== req.user.id && !['MODERATOR', 'ADMIN'].includes(req.user.role)) {
    throw new AppError('אין הרשאה', 403);
  }

  await prisma.deal.update({
    where: { id },
    data: { status: 'EXPIRED' },
  });

  res.json({ message: 'המבצע סומן כפג תוקף' });
}));

// POST /api/deals/merge — merge two deals (moderator+)
router.post('/merge', auth, requireRole('MODERATOR'), asyncHandler(async (req, res) => {
  const { sourceId, targetId } = req.body;

  if (!sourceId || !targetId) throw new AppError('נדרשים sourceId ו-targetId', 400);
  if (sourceId === targetId) throw new AppError('לא ניתן למזג מבצע עם עצמו', 400);

  const [source, target] = await Promise.all([
    prisma.deal.findUnique({ where: { id: sourceId }, include: { photos: true, reports: true } }),
    prisma.deal.findUnique({ where: { id: targetId }, include: { photos: true, reports: true } }),
  ]);

  if (!source || !target) throw new AppError('מבצע לא נמצא', 404);

  // Move photos from source to target
  await prisma.dealPhoto.updateMany({
    where: { dealId: sourceId },
    data: { dealId: targetId },
  });

  // Move reports from source to target (skip duplicates)
  for (const report of source.reports) {
    const existing = target.reports.find((r) => r.userId === report.userId);
    if (!existing) {
      await prisma.dealReport.create({
        data: {
          dealId: targetId,
          userId: report.userId,
          comment: report.comment,
        },
      });
    }
  }

  // Update target report count
  const newReportCount = target.reportCount + source.reports.filter(
    (r) => !target.reports.find((tr) => tr.userId === r.userId)
  ).length;

  await prisma.deal.update({
    where: { id: targetId },
    data: {
      reportCount: newReportCount,
      isHot: { set: true },
      isVerified: { set: newReportCount >= 3 },
    },
  });

  // Mark source as merged
  await prisma.deal.update({
    where: { id: sourceId },
    data: {
      status: 'MERGED',
      mergedIntoId: targetId,
    },
  });

  res.json({
    message: 'המבצעים מוזגו בהצלחה',
    targetId,
    newReportCount,
  });
}));

module.exports = router;
