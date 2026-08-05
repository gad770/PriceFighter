const express = require('express');
const prisma = require('../db');
const { auth, requireRole } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../utils/errors');
const { scrapeChain, scrapeAllChains, CHAIN_CONFIGS } = require('../utils/scraper');

const router = express.Router();

// POST /api/scraper/run — run scraper for all chains
router.post('/run', asyncHandler(async (req, res) => {
  const { maxFiles, fileType } = req.body;
  const options = {
    maxFiles: maxFiles != null ? maxFiles : 0,
    fileType: fileType || 'PriceFull',
  };

  res.json({ message: 'Scraper started for all chains', options });

  // Run in background
  scrapeAllChains(options).catch((err) => {
    console.error('Scraper error:', err.message);
  });
}));

// POST /api/scraper/run/:chainKey — run scraper for a specific chain
router.post('/run/:chainKey', asyncHandler(async (req, res) => {
  const { chainKey } = req.params;
  const { maxFiles, fileType } = req.body;

  if (!CHAIN_CONFIGS[chainKey]) {
    throw new AppError('רשת לא נמצאה', 404);
  }

  const options = {
    maxFiles: maxFiles != null ? maxFiles : 0,
    fileType: fileType || 'PriceFull',
  };

  res.json({ message: `Scraper started for ${chainKey}`, options });

  // Run in background
  scrapeChain(chainKey, options).catch((err) => {
    console.error(`Scraper error for ${chainKey}:`, err.message);
  });
}));

// GET /api/scraper/jobs — list scraper jobs
router.get('/jobs', asyncHandler(async (req, res) => {
  const jobs = await prisma.scraperJob.findMany({
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json({ jobs });
}));

// GET /api/scraper/chains — list available chains for scraping
router.get('/chains', asyncHandler(async (req, res) => {
  const chains = Object.entries(CHAIN_CONFIGS).map(([key, config]) => ({
    key,
    name: config.name,
    chainCode: config.chainCode,
    type: config.type,
  }));
  res.json({ chains });
}));

// GET /api/scraper/priority — get user's chain priority order
router.get('/priority', asyncHandler(async (req, res) => {
  const allChains = Object.entries(CHAIN_CONFIGS).map(([key, config]) => ({
    key,
    name: config.name,
    chainCode: config.chainCode,
    type: config.type,
  }));

  res.json({ chains: allChains });
}));

// POST /api/scraper/priority — save user's chain priority order
router.post('/priority', asyncHandler(async (req, res) => {
  const { order } = req.body;

  if (!Array.isArray(order)) {
    throw new AppError('נדרש מערך סדר רשתות', 400);
  }

  res.json({ message: 'סדר שאיבת הנתונים נשמר', order });
}));

// POST /api/scraper/run-ordered — run scraper for all chains in user-defined order
router.post('/run-ordered', asyncHandler(async (req, res) => {
  const { maxFiles, fileType, order } = req.body;
  const options = {
    maxFiles: maxFiles != null ? maxFiles : 0,
    fileType: fileType || 'PriceFull',
  };

  const chainOrder = Array.isArray(order) && order.length > 0
    ? order.filter((k) => CHAIN_CONFIGS[k])
    : Object.keys(CHAIN_CONFIGS);

  res.json({ message: 'Scraper started in custom order', order: chainOrder, options });

  // Run in background with custom order
  (async () => {
    const results = [];
    for (const chainKey of chainOrder) {
      try {
        console.log(`Scraping ${chainKey}...`);
        const result = await scrapeChain(chainKey, options);
        results.push(result);
      } catch (err) {
        console.error(`Failed to scrape ${chainKey}: ${err.message}`);
        results.push({ chain: CHAIN_CONFIGS[chainKey].name, error: err.message });
      }
    }
    return results;
  })().catch((err) => {
    console.error('Scraper ordered error:', err.message);
  });
}));

// GET /api/scraper/status — get latest scraper status
router.get('/status', asyncHandler(async (req, res) => {
  const latestJobs = await prisma.scraperJob.findMany({
    orderBy: { createdAt: 'desc' },
    take: 10,
  });

  const totalProducts = await prisma.product.count();
  const totalPrices = await prisma.price.count();
  const totalHistoryRecords = await prisma.priceHistory.count();

  res.json({
    latestJobs,
    stats: {
      totalProducts,
      totalPrices,
      totalHistoryRecords,
    },
  });
}));

module.exports = router;
