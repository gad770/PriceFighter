const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

function generateTokens(userId) {
  const accessToken = jwt.sign({ userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
  });
  const refreshToken = jwt.sign({ userId }, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  });
  return { accessToken, refreshToken };
}

function generateOtp() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

async function sendOtp(phone, code) {
  const provider = process.env.SMS_PROVIDER || 'mock';
  if (provider === 'mock') {
    console.log(`[MOCK SMS] To: ${phone}, Code: ${code}`);
    return;
  }
  // TODO: implement real SMS provider (Twilio, etc.)
  console.log(`[SMS] To: ${phone}, Code: ${code}`);
}

function haversineDistance(lat1, lng1, lat2, lng2) {
  const R = 6371; // km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function calculateSmartScore(price, distanceKm, costPerKm = 2.5) {
  return price + distanceKm * costPerKm;
}

function calculateUnitPrice(price, unitSize) {
  if (!unitSize) return null;
  const match = unitSize.match(/([\d.]+)\s*(גרם|מ"ל|ליטר|ק"ג|מ"ר|יח'|יחידה)/);
  if (!match) return null;
  const amount = parseFloat(match[1]);
  const unit = match[2];
  if (!amount) return null;

  const unitMap = {
    'גרם': { factor: 100, label: '₪/100גרם' },
    'מ"ל': { factor: 100, label: '₪/100מ"ל' },
    'ליטר': { factor: 1, label: '₪/ליטר' },
    'ק"ג': { factor: 1, label: '₪/ק"ג' },
    'מ"ר': { factor: 1, label: '₪/מ"ר' },
    "יח'": { factor: 1, label: '₪/יחידה' },
    'יחידה': { factor: 1, label: '₪/יחידה' },
  };

  const config = unitMap[unit];
  if (!config) return null;

  return {
    price: (price / amount) * config.factor,
    label: config.label,
  };
}

function normalizeText(text) {
  if (!text) return '';
  return text
    .toLowerCase()
    .replace(/[^\w\u0590-\u05FF\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function textSimilarity(a, b) {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return 0;

  const wordsA = new Set(na.split(' '));
  const wordsB = new Set(nb.split(' '));
  const intersection = [...wordsA].filter((w) => wordsB.has(w));
  const union = new Set([...wordsA, ...wordsB]);
  return intersection.length / union.size;
}

module.exports = {
  generateTokens,
  generateOtp,
  sendOtp,
  haversineDistance,
  calculateSmartScore,
  calculateUnitPrice,
  normalizeText,
  textSimilarity,
};
