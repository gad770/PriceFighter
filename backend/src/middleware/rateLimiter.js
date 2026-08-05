/**
 * Simple in-memory rate limiter (replace with Redis in production)
 */
const rateLimit = require('express-rate-limit');

const apiLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000'),
  max: parseInt(process.env.RATE_LIMIT_MAX || '100'),
  message: { error: 'יותר מדי בקשות. נסה שוב בעוד רגע.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const priceUploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: parseInt(process.env.PRICE_UPLOAD_LIMIT_PER_HOUR || '10'),
  message: { error: 'הגעת למגבלת העלאת מחירים לשעה. נסה שוב מאוחר יותר.' },
  standardHeaders: true,
  legacyHeaders: false,
});

module.exports = { apiLimiter, priceUploadLimiter };
