const express = require('express');
const prisma = require('../db');
const { auth, requireRole } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../utils/errors');
const { convertPostToDeal } = require('../utils/facebookParser');

const router = express.Router();

// All Facebook routes require MODERATOR+ (for security)
router.use(auth, requireRole('MODERATOR'));

// GET /api/facebook/sources — list all FB group sources
router.get('/sources', asyncHandler(async (req, res) => {
  const sources = await prisma.facebookSource.findMany({
    include: {
      _count: { select: { posts: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json({
    sources: sources.map((s) => ({
      id: s.id,
      groupName: s.groupName,
      groupUrl: s.groupUrl,
      isActive: s.isActive,
      lastScrapedAt: s.lastScrapedAt,
      scrapeInterval: s.scrapeInterval,
      postCount: s._count.posts,
    })),
  });
}));

// POST /api/facebook/sources — add a FB group to monitor
router.post('/sources', asyncHandler(async (req, res) => {
  const { groupName, groupUrl, groupId, scrapeInterval } = req.body;

  if (!groupName || !groupUrl) {
    throw new AppError('נדרשים: groupName, groupUrl', 400);
  }

  const existing = await prisma.facebookSource.findFirst({
    where: { groupUrl },
  });
  if (existing) throw new AppError('קבוצה זו כבר קיימת', 409);

  const source = await prisma.facebookSource.create({
    data: {
      groupName,
      groupUrl,
      groupId: groupId || null,
      scrapeInterval: scrapeInterval || 30,
    },
  });

  res.status(201).json({ message: 'הקבוצה נוספה למעקב', source });
}));

// PUT /api/facebook/sources/:id — toggle active
router.put('/sources/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { isActive, scrapeInterval } = req.body;

  const source = await prisma.facebookSource.update({
    where: { id },
    data: {
      ...(isActive !== undefined && { isActive }),
      ...(scrapeInterval !== undefined && { scrapeInterval }),
    },
  });

  res.json({ source });
}));

// GET /api/facebook/posts — list scraped posts (unconverted first)
router.get('/posts', asyncHandler(async (req, res) => {
  const { sourceId, converted, page = 1, limit = 30 } = req.query;
  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);

  const where = {
    ...(sourceId && { sourceId }),
    ...(converted === 'true' && { dealId: { not: null } }),
    ...(converted === 'false' && { dealId: null }),
  };

  const posts = await prisma.facebookPost.findMany({
    where,
    include: {
      source: { select: { groupName: true } },
      deal: { select: { id: true, title: true } },
    },
    orderBy: { postedAt: 'desc' },
    skip: (pageNum - 1) * limitNum,
    take: limitNum,
  });

  res.json({
    posts: posts.map((p) => ({
      id: p.id,
      postId: p.postId,
      postUrl: p.postUrl,
      authorName: p.authorName,
      content: p.content,
      imageUrl: p.imageUrl,
      postedAt: p.postedAt,
      scrapedAt: p.scrapedAt,
      source: p.source.groupName,
      dealId: p.dealId,
      dealTitle: p.deal?.title,
    })),
    page: pageNum,
  });
}));

// POST /api/facebook/posts/import — manually import a post
router.post('/posts/import', asyncHandler(async (req, res) => {
  const { sourceId, postId, postUrl, authorName, content, imageUrl, postedAt } = req.body;

  if (!sourceId || !postId || !content) {
    throw new AppError('נדרשים: sourceId, postId, content', 400);
  }

  const existing = await prisma.facebookPost.findUnique({ where: { postId } });
  if (existing) throw new AppError('פוסט זה כבר קיים', 409);

  const post = await prisma.facebookPost.create({
    data: {
      sourceId,
      postId,
      postUrl: postUrl || null,
      authorName: authorName || null,
      content,
      imageUrl: imageUrl || null,
      postedAt: postedAt ? new Date(postedAt) : new Date(),
    },
  });

  res.status(201).json({ message: 'הפוסט יובא', post });
}));

// POST /api/facebook/posts/:id/convert — convert post to deal
router.post('/posts/:id/convert', asyncHandler(async (req, res) => {
  const { id } = req.params;

  const result = await convertPostToDeal(id, req.user.id);
  res.json(result);
}));

// POST /api/facebook/posts/batch-convert — convert multiple posts
router.post('/posts/batch-convert', asyncHandler(async (req, res) => {
  const { postIds } = req.body;

  if (!Array.isArray(postIds) || postIds.length === 0) {
    throw new AppError('נדרש מערך postIds', 400);
  }

  const results = [];
  for (const postId of postIds) {
    try {
      const result = await convertPostToDeal(postId, req.user.id);
      results.push({ postId, ...result, success: true });
    } catch (err) {
      results.push({ postId, message: err.message, success: false });
    }
  }

  res.json({ results });
}));

// POST /api/facebook/scrape — trigger scrape (stub for production)
router.post('/scrape', asyncHandler(async (req, res) => {
  const { sourceId } = req.body;

  const sources = sourceId
    ? [await prisma.facebookSource.findUnique({ where: { id: sourceId } })]
    : await prisma.facebookSource.findMany({ where: { isActive: true } });

  if (!sources[0]) throw new AppError('לא נמצאו קבוצות לאיסוף', 404);

  // In production, this would trigger a scraping job (Puppeteer, Graph API, etc.)
  // For now, return instructions
  res.json({
    message: 'איסוף פוסטים התחיל (stub)',
    sources: sources.map((s) => ({
      id: s.id,
      groupName: s.groupName,
      groupUrl: s.groupUrl,
      note: 'בproduction, כאן ירוץ scraper אוטומטי שיאסוף פוסטים מהקבוצה',
    })),
    hint: 'להלן אפשרויות יישום:',
    options: [
      '1. Facebook Graph API — דורש App Review + permissions',
      '2. Puppeteer/Playwright — סריקה אוטומטית של דף הקבוצה',
      '3. Manual import — ייבוא ידני דרך /api/facebook/posts/import',
      '4. Browser extension — תוסף ששולח פוסטים ל-API',
    ],
  });
}));

module.exports = router;
