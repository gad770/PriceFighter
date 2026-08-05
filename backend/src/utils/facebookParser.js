const prisma = require('../db');
const { asyncHandler, AppError } = require('../utils/errors');
const { textSimilarity, normalizeText } = require('./helpers');

// ============ FACEBOOK SCRAPER ============
// This module collects posts from Facebook groups that share deals/promotions.
// In production, this would use Facebook Graph API or a scraping service.
// For MVP, we provide a manual import endpoint + a scheduled scraper stub.

/**
 * Parse a Facebook post text and extract deal information
 */
function parseFacebookPost(content) {
  if (!content) return null;

  const text = content.trim();

  // Try to extract business name (usually at start or in quotes)
  const businessMatch = text.match(/["«](.+?)["»]/) || text.match(/^([^,\n-]+)/);
  const businessName = businessMatch ? businessMatch[1].trim() : 'לא צוין';

  // Try to extract price (₪ or ש"ח)
  const priceMatches = text.match(/(\d+(?:\.\d+)?)\s*₪/g) || text.match(/(\d+(?:\.\d+)?)\s*ש"ח/g);
  let regularPrice = null;
  let salePrice = null;
  if (priceMatches && priceMatches.length >= 2) {
    const prices = priceMatches.map((p) => parseFloat(p.replace(/[^\d.]/g, '')));
    prices.sort((a, b) => b - a);
    regularPrice = prices[0];
    salePrice = prices[1];
  } else if (priceMatches && priceMatches.length === 1) {
    salePrice = parseFloat(priceMatches[0].replace(/[^\d.]/g, ''));
  }

  // Try to extract discount percentage
  const percentMatch = text.match(/(\d+)\s*%/);
  const discountPercent = percentMatch ? parseInt(percentMatch[1]) : null;

  // Try to extract address (Hebrew addresses often start with street name)
  const addressMatch = text.match(/(\d+\s+[א-ת]+|[א-ת]+\s+\d+)/);
  const address = addressMatch ? addressMatch[0] : null;

  // Detect deal type
  let dealType = 'SALE';
  if (/1\+1|1\+2|אחד פלוס/.test(text)) dealType = 'ONE_PLUS_ONE';
  else if (/סגירה|פינוי|clearance/i.test(text)) dealType = 'CLEARANCE';
  else if (/מבצע בזק|flash/i.test(text)) dealType = 'FLASH_SALE';
  else if (/מועדון|club/i.test(text)) dealType = 'CLUB_PRICE';
  else if (/כמות|bulk/i.test(text)) dealType = 'BULK_DISCOUNT';

  // Generate title
  let title = businessName;
  if (discountPercent) title += ` - ${discountPercent}% הנחה`;
  else if (salePrice) title += ` - ₪${salePrice}`;
  else if (regularPrice) title += ` - ₪${regularPrice}`;

  return {
    title: title.substring(0, 100),
    description: text,
    businessName: businessName.substring(0, 100),
    businessAddress: address,
    regularPrice,
    salePrice,
    discountPercent,
    dealType,
  };
}

/**
 * Convert a Facebook post to a Deal
 */
async function convertPostToDeal(postId, userId) {
  const post = await prisma.facebookPost.findUnique({
    where: { id: postId },
    include: { source: true },
  });

  if (!post) throw new AppError('פוסט לא נמצא', 404);
  if (post.dealId) return { dealId: post.dealId, message: 'כבר הומר' };

  const parsed = parseFacebookPost(post.content);
  if (!parsed) throw new AppError('לא הצלחנו לפרסר את הפוסט', 400);

  // Check for duplicates in existing deals
  const existingDeals = await prisma.deal.findMany({
    where: {
      status: { in: ['ACTIVE', 'PENDING'] },
      businessName: { contains: parsed.businessName, mode: 'insensitive' },
    },
  });

  for (const existing of existingDeals) {
    const sim = textSimilarity(parsed.description, existing.description || '');
    if (sim > 0.5) {
      // Link post to existing deal
      await prisma.facebookPost.update({
        where: { id: postId },
        data: { dealId: existing.id },
      });
      return { dealId: existing.id, message: 'הפוסט קושר למבצע קיים' };
    }
  }

  // Create new deal from post
  const deal = await prisma.deal.create({
    data: {
      ...parsed,
      source: 'FACEBOOK',
      sourceUrl: post.postUrl,
      sourceText: post.content,
      uploadedBy: userId,
      status: 'ACTIVE',
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  // If post has an image, add it as a photo
  if (post.imageUrl) {
    await prisma.dealPhoto.create({
      data: {
        dealId: deal.id,
        imageUrl: post.imageUrl,
        uploadedBy: userId,
      },
    });
  }

  // Link post to deal
  await prisma.facebookPost.update({
    where: { id: postId },
    data: { dealId: deal.id },
  });

  return { dealId: deal.id, message: 'הפוסט הומר למבצע' };
}

module.exports = {
  parseFacebookPost,
  convertPostToDeal,
};
