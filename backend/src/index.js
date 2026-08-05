const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static files for uploaded images
app.use('/uploads', express.static(require('path').join(__dirname, '..', 'uploads')));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/chains', require('./routes/chains'));
app.use('/api/products', require('./routes/products'));
app.use('/api/prices', require('./routes/prices'));
app.use('/api/rankings', require('./routes/rankings'));
app.use('/api/lists', require('./routes/lists'));
app.use('/api/nearme', require('./routes/nearme'));
app.use('/api/nav', require('./routes/nav'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/home', require('./routes/home'));
app.use('/api/community', require('./routes/community'));
app.use('/api/deals', require('./routes/deals'));
app.use('/api/facebook', require('./routes/facebook'));
app.use('/api/chain-portal', require('./routes/chainPortal'));
app.use('/api/compare', require('./routes/compare'));
app.use('/api/requests', require('./routes/requests'));
app.use('/api/scraper', require('./routes/scraper'));

// Error handler
app.use((err, req, res, next) => {
  console.error('[ERROR]', err.message);
  res.status(err.statusCode || 500).json({
    error: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`PriceFighter API running on port ${PORT}`);

  // Daily scraper — runs at 6:00 AM Israel time (UTC+3)
  if (process.env.ENABLE_DAILY_SCRAPER === 'true') {
    const { scrapeAllChains } = require('./utils/scraper');
    const MS_PER_DAY = 24 * 60 * 60 * 1000;

    function scheduleNextScrape() {
      const now = new Date();
      const israelOffset = 3 * 60 * 60 * 1000;
      const israelNow = new Date(now.getTime() + israelOffset);
      const nextRun = new Date(israelNow);
      nextRun.setHours(6, 0, 0, 0);
      if (nextRun <= israelNow) nextRun.setDate(nextRun.getDate() + 1);
      const msUntilRun = nextRun.getTime() - israelNow.getTime();

      console.log(`[Scraper] Next daily scrape in ${Math.round(msUntilRun / 1000 / 60)} minutes`);

      setTimeout(async () => {
        console.log('[Scraper] Starting daily scrape...');
        try {
          await scrapeAllChains({ maxFiles: 10, fileType: 'Price' });
          console.log('[Scraper] Daily scrape completed');
        } catch (err) {
          console.error('[Scraper] Daily scrape failed:', err.message);
        }
        scheduleNextScrape();
      }, msUntilRun);
    }

    scheduleNextScrape();
  }
});
