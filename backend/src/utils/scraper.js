const axios = require('axios');
const zlib = require('zlib');
const { parseStringPromise } = require('xml2js');
const prisma = require('../db');
const ftp = require('basic-ftp');

// Israeli supermarket chains and their price transparency portals
const CHAIN_CONFIGS = {
  shufersal: {
    name: 'שופרסל',
    chainCode: '7290027600007',
    portalUrl: 'https://prices.shufersal.co.il/FileObject/UpdateCategory',
    type: 'html',
  },
  rami_levy: {
    name: 'רמי לוי',
    chainCode: '7290058140886',
    type: 'ftp',
    ftpHost: 'url.retail.publishedprices.co.il',
    ftpUsername: 'RamiLevi',
  },
  victory: {
    name: 'ויקטורי',
    chainCode: '7290273200004',
    type: 'ftp',
    ftpHost: 'url.retail.publishedprices.co.il',
    ftpUsername: 'Victory',
  },
  yochananof: {
    name: 'יוחננוף',
    chainCode: '7290803800003',
    type: 'ftp',
    ftpHost: 'url.retail.publishedprices.co.il',
    ftpUsername: 'Yochananof',
  },
  osher_ad: {
    name: 'אושר עד',
    chainCode: '7290103152017',
    type: 'ftp',
    ftpHost: 'url.retail.publishedprices.co.il',
    ftpUsername: 'osherad',
  },
  mega: {
    name: 'מגה',
    chainCode: '7290055700007',
    type: 'ftp',
    ftpHost: 'url.retail.publishedprices.co.il',
    ftpUsername: 'Mega',
  },
  yayinot_beitan: {
    name: 'יינות ביתן',
    chainCode: '7290725900003',
    type: 'ftp',
    ftpHost: 'url.retail.publishedprices.co.il',
    ftpUsername: 'YenotBitan',
  },
  tiv_taam: {
    name: 'טיב טעם',
    chainCode: '7290135200004',
    type: 'ftp',
    ftpHost: 'url.retail.publishedprices.co.il',
    ftpUsername: 'TivTaam',
  },
  hazi_hinam: {
    name: 'חצי חינם',
    chainCode: '7290700100008',
    type: 'html-table',
    portalUrl: 'https://shop.hazi-hinam.co.il/Prices',
  },
  super_pharm: {
    name: 'סופר-פארם',
    chainCode: '7290172900007',
    type: 'html-direct',
    portalUrl: 'http://prices.super-pharm.co.il',
  },
  bareket: {
    name: 'ברקת',
    chainCode: '7290875100001',
    type: 'bina',
    portalUrl: 'http://superbareket.binaprojects.com',
  },
  carrefour: {
    name: 'קרפור',
    chainCode: '7290055700007',
    type: 'publishprice-api',
    portalUrl: 'https://prices.carrefour.co.il',
  },
  keshet: {
    name: 'קשת תעודות',
    chainCode: '7290785400000',
    type: 'ftp',
    ftpHost: 'url.retail.publishedprices.co.il',
    ftpUsername: 'Keshet',
  },
  dor_alon: {
    name: 'דור אלון',
    chainCode: '7290492000005',
    type: 'ftp',
    ftpHost: 'url.retail.publishedprices.co.il',
    ftpUsername: 'doralon',
  },
  super_dash: {
    name: 'סופר דאש',
    chainCode: '7290873900009',
    type: 'ftp',
    ftpHost: 'url.retail.publishedprices.co.il',
    ftpUsername: 'SuperDash',
  },
};

/**
 * Get list of available price files from Shufersal portal
 * Supports multiple pages to get more files
 */
async function getShufersalFiles(category = 'Price', branchId = null, maxPages = 10) {
  const fileLinks = [];
  const seenUrls = new Set();

  for (let page = 1; page <= maxPages; page++) {
    const url = `https://prices.shufersal.co.il/FileObject/UpdateCategory?sort=BatchId&sortdir=DESC&page=${page}`;
    try {
      const response = await axios.get(url, { timeout: 30000 });
      const html = response.data;

      // Parse HTML to extract file links - decode HTML entities
      const linkRegex = /href="([^"]*\.gz[^"]*)"/g;
      let match;
      let pageHasFiles = false;

      while ((match = linkRegex.exec(html)) !== null) {
        let fileUrl = match[1]
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'");

        if (!fileUrl.startsWith('http')) {
          fileUrl = `https://prices.shufersal.co.il${fileUrl}`;
        }

        // Match category in the URL path (Price, PriceFull, Promos, PromosFull)
        const urlLower = fileUrl.toLowerCase();
        const catLower = category.toLowerCase();
        if ((urlLower.includes('/' + catLower) || urlLower.includes(catLower + '729')) && !seenUrls.has(fileUrl)) {
          seenUrls.add(fileUrl);
          fileLinks.push(fileUrl);
          pageHasFiles = true;
        }
      }

      if (!pageHasFiles) break; // No more pages
    } catch (err) {
      console.error(`[Scraper] Error fetching page ${page}:`, err.message);
      break;
    }
  }

  return fileLinks;
}

/**
 * List files from FTP server (Cerberus-based chains)
 */
async function getFtpFiles(config, fileType) {
  const client = new ftp.Client(30000);
  const files = [];

  try {
    await client.access({
      host: config.ftpHost,
      user: config.ftpUsername,
      password: '',
      port: 21,
    });

    const listing = await client.list();
    for (const file of listing) {
      if (file.isFile && file.name.endsWith('.gz') || file.name.endsWith('.xml')) {
        if (file.name.includes('PriceFull') && !file.name.includes('Promo')) {
          files.push({
            name: file.name,
            size: file.size,
          });
        }
      }
    }

    client.close();
  } catch (err) {
    console.log(`FTP list failed: ${err.message}`);
    try { client.close(); } catch (e) { }
  }

  return files;
}

/**
 * Download a file from FTP and parse as gz XML
 */
async function downloadAndParseFtpFile(config, fileName) {
  const client = new ftp.Client(60000);

  try {
    await client.access({
      host: config.ftpHost,
      user: config.ftpUsername,
      password: '',
      port: 21,
    });

    const chunks = [];
    const writable = require('stream').Writable({
      write(chunk, encoding, callback) {
        chunks.push(chunk);
        callback();
      },
    });

    await client.downloadTo(writable, fileName);
    client.close();

    const buffer = Buffer.concat(chunks);

    let xmlString;
    if (fileName.endsWith('.gz')) {
      const decompressed = zlib.gunzipSync(buffer);
      xmlString = decompressed.toString('utf-8');
    } else {
      xmlString = buffer.toString('utf-8');
    }

    const result = await parseStringPromise(xmlString, {
      explicitArray: false,
      mergeAttrs: true,
    });

    return result;
  } catch (err) {
    try { client.close(); } catch (e) { }
    throw err;
  }
}

/**
 * Download and decompress a .gz XML file
 */
async function downloadAndParseGzXml(url) {
  const response = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: 60000,
    maxContentLength: Infinity,
    maxBodyLength: Infinity,
    headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36' },
  });

  let xmlString;
  const buf = Buffer.from(response.data);

  if (buf[0] === 0x50 && buf[1] === 0x4b) {
    // ZIP file (PK header) — extract first entry
    const fileNameLen = buf.readUInt16LE(26);
    const extraLen = buf.readUInt16LE(28);
    const dataOffset = 30 + fileNameLen + extraLen;
    const compressedData = buf.subarray(dataOffset);
    const decompressed = zlib.inflateRawSync(compressedData);
    xmlString = decompressed.toString('utf-8');
  } else {
    // GZ file
    const decompressed = zlib.gunzipSync(buf);
    xmlString = decompressed.toString('utf-8');
  }

  const result = await parseStringPromise(xmlString, {
    explicitArray: false,
    mergeAttrs: true,
  });

  return result;
}

/**
 * Parse price items from XML data
 */
function parsePriceItems(xmlData) {
  const root = xmlData?.Root || xmlData;
  const items = root?.Items?.Item || root?.items?.item || [];
  const itemArray = Array.isArray(items) ? items : [items];

  return itemArray
    .filter((item) => item && item.ItemCode)
    .map((item) => ({
      barcode: String(item.ItemCode).trim(),
      name: String(item.ItemName || '').trim(),
      manufacturer: String(item.ManufactureName || '').trim() || null,
      unitQty: String(item.UnitQty || '').trim() || null,
      unitMeasure: String(item.UnitOfMeasure || '').trim() || null,
      price: parseFloat(item.ItemPrice) || null,
      updateDate: String(item.PriceUpdateTime || '').trim() || null,
    }))
    .filter((item) => item.barcode && item.barcode !== '0' && item.price);
}

/**
 * Parse promotion items from XML data
 */
function parsePromoItems(xmlData) {
  const root = xmlData?.Root || xmlData;
  const promos = root?.Promotions?.Promotion || root?.promotions?.promotion || [];
  const promoArray = Array.isArray(promos) ? promos : [promos];

  return promoArray
    .filter((p) => p && p.ItemCode)
    .map((p) => ({
      barcode: String(p.ItemCode).trim(),
      name: String(p.ItemName || '').trim(),
      promotionId: String(p.PromotionId || '').trim(),
      description: String(p.PromotionDescription || '').trim(),
      startDate: String(p.StartDate || '').trim(),
      endDate: String(p.EndDate || '').trim(),
      discountRate: parseFloat(p.DiscountRate) || null,
      minQty: parseInt(p.MinQty) || null,
      salePrice: parseFloat(p.AfterDiscountPrice) || null,
    }))
    .filter((p) => p.barcode && p.barcode !== '0');
}

/**
 * Find or create a product by barcode
 */
async function findOrCreateProduct(item) {
  if (!item.barcode || item.barcode === '0') return null;

  let product = await prisma.product.findUnique({
    where: { barcode: item.barcode },
  });

  if (!product) {
    const category = guessCategory(item.name);
    product = await prisma.product.create({
      data: {
        barcode: item.barcode,
        name: item.name,
        category,
        brand: item.manufacturer,
        manufacturer: item.manufacturer,
        unitSize: item.unitQty ? `${item.unitQty} ${item.unitMeasure || ''}`.trim() : null,
        imageUrl: generateImageUrl(item.name, item.barcode),
      },
    });
  }

  return product;
}

/**
 * Guess product category from name (Hebrew)
 */
function guessCategory(name) {
  const categories = {
    Dairy: ['חלב', 'גבינה', 'יוגורט', 'קוטג', 'שוקו', 'קפיר', 'ריקוטה', 'מסקרפונה', 'בורגר', 'פטה', 'שמנת', 'אשל', 'לבנה', 'גבינות', 'פרומז׳', 'פטריות על'],
    Eggs: ['ביצים', 'ביצה', 'חביתה'],
    Meat: ['בשר', 'עוף', 'הודו', 'כבד', 'נקניק', 'פסטרמה', 'קבב', 'שניצל', 'סטייק', 'כתף', 'חזה', 'שוק', 'פרגית', 'טלה', 'בקר', 'עגל', 'סלמי', 'בולוניה', 'נקניקייה', 'בשר טחון', 'פרוסות'],
    Fish: ['דג', 'סלמון', 'טונה', 'מקרל', 'סרדין', 'הרינג', 'בקלה', 'אמנון', 'דניס', 'לוקוס', 'פורל'],
    Bakery: ['לחם', 'בגט', 'פיתה', 'בורקס', 'עוגה', 'ביסקוויט', 'קוגלהוף', 'מאפה', 'רוגעלך', 'קרואסון', 'צאלר', 'פוגאס', 'בריוש', 'פריך', 'טורטה', 'פאי', 'פלאן', 'קרקר', 'פריקסה', 'בייגל', 'צ׳לה', 'חלה', 'לחם אחיד', 'קמח'],
    Vegetables: ['ירק', 'עגבני', 'מלפפון', 'גזר', 'בצל', 'תפוח אדמה', 'כרוב', 'חסה', 'מלון', 'פלפל', 'מרווה', 'בטטה', 'קישוא', 'חציל', 'דלעת', 'שעועית', 'אפונה', 'ברוקולי', 'כרובית', 'סלרי', 'צנון', 'צנונית', 'סלק', 'שום', 'כוסברה', 'פטרוזיליה', 'שמיר', 'נענע', 'רוקט', 'ארוגולה', 'לוף', 'ארטישוק', 'אספרגוס', 'אבוקדו', 'תירס', 'פטריות', 'שמפיניון', 'פורציני', 'בוקצ׳ה', 'במיה', 'אפונה', 'עלים', 'סלק עלים', 'מנגולד', 'קייל'],
    Fruits: ['פרי', 'תפוח', 'בננה', 'תפוז', 'אגס', 'ענב', 'אבטיח', 'מלון', 'אננס', 'מנגו', 'שזיף', 'אפרסק', 'נקטרינה', 'דובדבן', 'תות', 'פטל', 'אוכמני', 'קיווי', 'לימון', 'אשכולית', 'תאנה', 'רימון', 'פסיפלורה', 'ליצ׳י', 'שרי', 'ענבים', 'משמש', 'קוקוס', 'פומלה', 'מנדרינה', 'קלמנטינה', 'פומלית', 'אורנה', 'פקאן', 'פירות יבשים', 'תמר', 'זית', 'אגוז', 'שקד', 'פקאן', 'לוז', 'בוטנים'],
    Beverages: ['שתייה', 'מיץ', 'קולה', 'מים', 'בירה', 'יין', 'סודה', 'תה', 'קפה', 'אספרסו', 'פריגת', 'טיפה', 'משקה', 'אנרגיה', 'ספרייט', 'פנטה', 'שוופס', 'תותית', 'ענבים', 'מים מינרליים', 'בקבוק', 'פחית', 'אייסטי', 'לימונדה', 'שמפניה', 'עראק', 'וודקה', 'ויסקי', 'ג׳ין', 'טקילה', 'ברנדי', 'ליקר', 'קוניאק', 'רום', 'מרטיני', 'אמפר'],
    Pantry: ['אורז', 'פסטה', 'קמח', 'סוכר', 'שמן', 'מלח', 'פלפל שחור', 'דבש', 'ריבה', 'שימורים', 'טונה', 'תירס', 'אפונה', 'עגבניות מרוסקות', 'רסק', 'קטשופ', 'חרדל', 'מיונז', 'סויה', 'וסאבי', 'אורז בסמי', 'קוסקוס', 'פתיתים', 'ניוקי', 'ספגטי', 'פנה', 'מקרוני', 'אטריות', 'סולת', 'קוואקר', 'פולנטה', 'בורגול', 'עדשים', 'שעועית', 'חומוס יבש', 'טחנה', 'פירה', 'אבקת אפייה', 'שמרים', 'וניל', 'קקאו', 'שוקולית', 'אגוזים', 'פקאן', 'פיסטוק', 'קשיו', 'מלבס', 'צימוקים', 'קרנב', 'חמוצים', 'זיתים', 'פלפלים חריפים'],
    Snacks: ['שוקולד', 'ביסקוויט', 'חטיף', 'גלידה', 'ופל', 'פרינגלס', 'דוריטוס', 'במבה', 'ביסלי', 'תפוצ׳יפס', 'פופקורן', 'קראקר', 'פריכיות', 'טורטיות', 'צ׳יפס', 'ממתקים', 'מרשמלו', 'סוכריות', 'טופי', 'שוקו', 'פרוסה', 'טבלואים', 'מנה חמה', 'מנה קרה'],
    Cereal: ['קורנפלקס', 'גרנולה', 'מוזלי', 'אוסם', 'פתיתים', 'שיבולת שועל', 'קוואקר', 'אסאם', 'בננה מילק', 'כריות', 'כדורי שוקולד'],
    Frozen: ['גלידה', 'קפוא', 'פרוזן', 'שניצל קפוא', 'פיצה קפואה', 'בצק קפוא', 'ירקות קפואים', 'פירות קפואים', 'אסאדו', 'קציצות', 'פלאפל', 'בורקס קפוא'],
    Health: ['משחה', 'תרופה', 'ויטמין', 'מגבון', 'סבון', 'שמפו', 'מרכך', 'דאודורנט', 'מברשת', 'משחת שיניים', 'צמר גפן', 'פלסטר', 'טמפון', 'תחבושת', 'קונדום', 'מגבונים', 'אלכוהול', 'ציוד רפואי', 'תוסף מזון', 'אומגה', 'ברזל', 'ויטמין c', 'מלטונין', 'פרוביוטיקה'],
    Cleaning: ['אבקה', 'ניקוי', 'סבון כלים', 'מסיר שומן', 'אקונומיקה', 'מרכך כביסה', 'אבקת כביסה', 'מסיר אבן', 'מנקה אסלה', 'מטאטא', 'מגב', 'שקית זבל', 'מגבונים לרצפה', 'מסיר אבק', 'מצחצח', 'מרענן אוויר', 'ספריי'],
    Baby: ['תינוק', 'בדים', 'חיתול', 'מוצץ', 'בקבוק', 'פורמולה', 'מזון תינוקות', 'גרבר', 'מאלט', 'תה תינוקות', 'בבתאי', 'שמפו תינוקות', 'קרם תינוקות'],
    Pets: ['כלב', 'חתול', 'מזון לחיות', 'כלבלב', 'גורי', 'טונה לחתולים', 'חטיף לכלב', 'חול לחתולים', 'רצועה', 'צעצוע לכלב'],
  };

  for (const [category, keywords] of Object.entries(categories)) {
    for (const keyword of keywords) {
      if (name.includes(keyword)) return category;
    }
  }

  // Additional checks for personal care and cosmetics
  const personalCareKeywords = ['שפתון', 'קרם', 'מסכה', 'שמפו', 'מסקרה', 'קונסילר', 'פלטה', 'צלליות', 'מייק אפ', 'מייקאפ', 'לק', 'מסרק', 'ג\'ל', 'קולסטון', 'בלונד', 'שיער', 'עיניים', 'פנים', 'גוף', 'קולגן', 'ביוטי', 'אנטי איגינג', 'ספריי', 'בושם', 'אדט', 'אדפ', 'דאודורנט', 'סבון', 'ג\'ל אמבט', 'קולגייט', 'ליסטרין', 'מברשת', 'סבוקלם', 'ויטלאז', 'פתיתי ש.שועל', 'תחתוני', 'מכנסוני', 'חומצה פולית', 'בנפייבר', 'עזרה ראשונה', 'קופסת פלסטיק', 'מרקייה', 'גיים', 'אקסלנס', 'ק.גוף', 'עיפרון', 'גבות', 'עט', 'ליפסטיק', 'פרוטאין', 'פודרה', 'סומק', 'איילנר', 'בלאש', 'קוטקס', 'תחבושות', 'סכינים', 'סכיני', 'גילוח', 'קיסמי', 'חוט דנטלי', 'מוצצי', 'מחדד', 'בראו', 'טיינט', 'אידול', 'פיוצ\'ריסט', 'לונגיויטי', 'נטורטינט', 'מולטי גין', 'קולור', 'ליפ באלם', 'מארז', 'ברברי', 'LEGEND', 'MYSLF', 'La vie', 'גאס', 'קרחון', 'גומיגם', 'קוקטייל', 'איבן', 'גורדן', 'סופר Q10', 'פארו', 'עפרון', 'שפתיים', 'מראה', 'קורן', 'אקטיגל', 'רול און', 'אפטר שייב', 'רקסונה', 'טבק', 'מרלבורו', 'גלייז', 'גלוס', 'גליס', 'מחמיא', 'תלתלים', 'שיזוף', 'סקין', 'טונר', 'ספיד סטיק', 'דרמה', 'אלו גלי', 'גזה', 'משטחי', 'החתלה', 'בייביליסט', 'מחליק', 'מב.שיניים', 'מברשות', 'רפיד', 'INVICTUS', 'VERSACE', 'EROS', 'OLYMPEA', 'Explorer', 'Ted Lapidus', 'MON PARIS', 'אמבר', 'בורן אין', 'רומא', 'זאן פול', 'גוטייה', 'אנג או', 'דמון', 'פרוטק', 'ווין', 'וינטר', 'גינקו', 'בילובה', 'ספירולינה', 'סירופ', 'חיזוקית', 'א.ד.ט', 'א.ד.פ', 'א.ש.שקיות', 'מ.כביסה', 'שיבה'];
  for (const kw of personalCareKeywords) {
    if (name.includes(kw)) return 'PersonalCare';
  }

  // Baby products
  const babyKeywords = ['סימילאק', 'גולד נאושור', 'תכלת', 'בייבי', 'משטחי החתלה', 'מוצצי סיליקון', 'בבתאי'];
  for (const kw of babyKeywords) {
    if (name.includes(kw)) return 'Baby';
  }

  // Food items that weren't caught
  const foodKeywords = ['מרק', 'רוטב', 'ממרח', 'פתיתי', 'עלי', 'תרד', 'קיסר', 'בנספק', 'ממתק', 'שוקולד', 'וופל', 'טורטה', 'קרקר', 'פריך', 'פוגאס', 'קרואסון', 'בייגל', 'קמח', 'סוכר', 'שמן', 'אורז', 'פסטה', 'קוסקוס', 'קוואקר', 'קורנפלקס', 'דגנים', 'מוזלי', 'גרנולה', 'דבש', 'ריבה', 'טחנה', 'טחינה', 'חומוס', 'פלאפל', 'בורגול', 'עדשים', 'שעועית', 'אפונה', 'תירס', 'סלט', 'ממלח', 'פלפל', 'מלח', 'כמון', 'כורכום', 'בהרט', 'פפריקה', 'אגוז', 'שקד', 'פקאן', 'פיסטוק', 'צימוקים', 'תמר', 'משמש', 'תאנה', 'חרוב', 'לוז', 'בוטנים', 'קשיו', 'מלבס', 'קרנב', 'חמוצים', 'זיתים', 'טונה', 'סרדין', 'מקרל', 'שימורים', 'רסק', 'קטשופ', 'חרדל', 'מיונז', 'סויה', 'אטריות', 'ניוקי', 'ספגטי', 'מקרוני', 'פנה', 'פתיתים', 'סולת', 'פולנטה', 'שמרים', 'אבקת אפייה', 'וניל', 'קקאו', 'שוקולית', 'זעתר', 'לחמניות', 'לחמנית', 'מצות', 'לל"ג', 'לאפיית', 'עוגות', 'תערובת', 'מיקס', 'כוכבים', 'גלוטן', 'עירית', 'במבה', 'ביסלי', 'פרינגלס', 'צ\'יפס', 'חטיף', 'פופקורן', 'קראקר', 'פריכיות', 'טורטיות', 'ממתקים', 'סוכריות', 'מרשמלו', 'טופי', 'פרוסה', 'טבלואים', 'מנה חמה', 'מנה קרה', 'קורנפלקס', 'כריות', 'כדורי שוקולד', 'בננה מילק', 'אסאם', 'אוסם', 'שיבולת', 'קשוא', 'זוקיני', 'בונבונ', 'פררו', 'רושה', 'סנדביץ', 'גריןליט', 'חריפה', 'המסעדה', 'בונבונ'];
  for (const kw of foodKeywords) {
    if (name.includes(kw)) return 'Pantry';
  }

  return 'Other';
}

/**
 * Generate a product image URL based on product name
 */
function generateImageUrl(name, barcode) {
  // Use a placeholder image service with the product name
  const encodedName = encodeURIComponent(name.substring(0, 40));
  return `https://via.placeholder.com/150/2563EB/ffffff?text=${encodedName}`;
}

/**
 * Ensure chain exists in DB, create if not
 */
async function ensureChain(chainKey) {
  const config = CHAIN_CONFIGS[chainKey];
  if (!config) throw new Error(`Unknown chain: ${chainKey}`);

  // Try to find by name
  let chain = await prisma.chain.findFirst({
    where: { name: { contains: config.name, mode: 'insensitive' } },
  });

  if (!chain) {
    // Find any admin user to be createdBy
    const admin = await prisma.user.findFirst({
      where: { role: 'ADMIN' },
    });
    const createdBy = admin?.id || (await prisma.user.findFirst())?.id;
    if (!createdBy) throw new Error('No user found for chain creation');

    chain = await prisma.chain.create({
      data: {
        name: config.name,
        description: `רשת ${config.name}`,
        category: 'FOOD',
        isOfficial: true,
        isVerified: true,
        createdBy,
      },
    });
  }

  return chain;
}

/**
 * Run scraper for a specific chain
 */
async function scrapeChain(chainKey, options = {}) {
  const { maxFiles = 5, fileType = 'Price' } = options;
  const config = CHAIN_CONFIGS[chainKey];
  if (!config) throw new Error(`Unknown chain: ${chainKey}`);

  const chain = await ensureChain(chainKey);

  const job = await prisma.scraperJob.create({
    data: {
      chainId: chain.id,
      fileType,
      status: 'RUNNING',
      startedAt: new Date(),
    },
  });

  try {
    let files = [];

    if (config.type === 'html') {
      files = await getShufersalFiles(fileType);
    } else if (config.type === 'html-table') {
      // Hazi Hinam: HTML page with Azure Blob links, paginate
      const maxPages = 3;
      for (let p = 1; p <= maxPages; p++) {
        try {
          const url = `${config.portalUrl}?p=${p}&t=1&d=`;
          const resp = await axios.get(url, {
            timeout: 15000,
            responseType: 'text',
            headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36' },
          });
          const html = resp.data;
          console.log(`[${chainKey}] html-table page ${p}: ${html.length} chars, has href: ${html.includes('href=')}, has blob: ${html.includes('blob.core.windows.net')}`);
          // Match href with double or single quotes
          const linkRegex = /href=["'](https?:\/\/[^"']*\.gz[^"']*)["']/g;
          let match;
          while ((match = linkRegex.exec(html)) !== null) {
            const fileUrl = match[1].replace(/&amp;/g, '&');
            if (fileUrl.includes('PriceFull') && !fileUrl.includes('Promo')) {
              files.push(fileUrl);
            }
          }
          // Also try blob.core.windows.net links without href
          const blobRegex = /(https?:\/\/[^"'\s<>]*blob\.core\.windows\.net[^"'\s<>]*\.gz)/g;
          while ((match = blobRegex.exec(html)) !== null) {
            const fileUrl = match[1].replace(/&amp;/g, '&');
            if (fileUrl.includes('PriceFull') && !fileUrl.includes('Promo') && !files.includes(fileUrl)) {
              files.push(fileUrl);
            }
          }
          console.log(`[${chainKey}] html-table page ${p}: found ${files.length} files so far`);
        } catch (err) {
          console.log(`html-table fetch page ${p} failed for ${chainKey}: ${err.message}`);
        }
      }
    } else if (config.type === 'html-direct') {
      // Super Pharm: HTML page with direct download links
      try {
        const resp = await axios.get(config.portalUrl, {
          timeout: 15000,
          responseType: 'text',
          headers: { 'User-Agent': 'Mozilla/5.0' },
        });
        const html = resp.data;
        const linkRegex = /href="([^"]*PriceFull[^"]*\.gz[^"]*)"/g;
        let match;
        while ((match = linkRegex.exec(html)) !== null) {
          let fileUrl = match[1].replace(/&amp;/g, '&');
          if (!fileUrl.startsWith('http')) {
            fileUrl = `${config.portalUrl}${fileUrl}`;
          }
          files.push(fileUrl);
        }
      } catch (err) {
        console.log(`html-direct fetch failed for ${chainKey}: ${err.message}`);
      }
    } else if (config.type === 'bina') {
      // Bareket: Bina JSON API
      try {
        const url = `${config.portalUrl}/MainIO_Hok.aspx?_=${config.chainCode}&wReshet=&WFileType=&WDate=&WStore=`;
        const resp = await axios.get(url, {
          timeout: 15000,
          responseType: 'json',
          headers: { 'User-Agent': 'Mozilla/5.0' },
        });
        const items = resp.data;
        console.log(`[${chainKey}] bina API returned ${Array.isArray(items) ? items.length : 'non-array'} items`);
        if (Array.isArray(items)) {
          for (const item of items) {
            if (item.FileNm && item.FileNm.startsWith('PriceFull') && !item.FileNm.includes('Promo')) {
              const fileUrl = `https://superbareket.binaprojects.com/Download/${item.FileNm}`;
              files.push(fileUrl);
            }
          }
          console.log(`[${chainKey}] bina: found ${files.length} price files`);
        }
      } catch (err) {
        console.log(`bina fetch failed for ${chainKey}: ${err.message}`);
      }
    } else if (config.type === 'publishprice-api') {
      // Carrefour: JSON API returns flat array of file URLs
      try {
        const resp = await axios.get(`${config.portalUrl}/api/`, {
          timeout: 30000,
          responseType: 'json',
          headers: { 'User-Agent': 'Mozilla/5.0' },
        });
        const fileList = resp.data;
        if (Array.isArray(fileList)) {
          for (const fileUrl of fileList) {
            if (fileUrl.includes('PriceFull') && !fileUrl.includes('Promo')) {
              files.push(fileUrl);
            }
          }
        }
      } catch (err) {
        console.log(`publishprice-api fetch failed for ${chainKey}: ${err.message}`);
      }
    } else if (config.type === 'ftp') {
      // FTP-based chains (Rami Levy, Osher Ad, etc.)
      const ftpFiles = await getFtpFiles(config, fileType);
      files = ftpFiles.map(f => f.name); // store file names, not URLs
      console.log(`[${chainKey}] FTP found ${files.length} files`);
    }

    // Fallback: if no PriceFull files found, try Price files
    if (files.length === 0 && config.type !== 'html' && config.type !== 'ftp') {
      console.log(`[${chainKey}] No PriceFull files found, falling back to Price files`);
      if (config.type === 'html-table') {
        const maxPages = 3;
        for (let p = 1; p <= maxPages; p++) {
          try {
            const url = `${config.portalUrl}?p=${p}&t=1&d=`;
            const resp = await axios.get(url, {
              timeout: 15000,
              responseType: 'text',
              headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36' },
            });
            const html = resp.data;
            const linkRegex = /href=["'](https?:\/\/[^"']*\.gz[^"']*)["']/g;
            let match;
            while ((match = linkRegex.exec(html)) !== null) {
              const fileUrl = match[1].replace(/&amp;/g, '&');
              if (fileUrl.includes('Price') && !fileUrl.includes('Promo') && !files.includes(fileUrl)) {
                files.push(fileUrl);
              }
            }
          } catch (err) {
            console.log(`html-table fallback page ${p} failed for ${chainKey}: ${err.message}`);
          }
        }
      } else if (config.type === 'html-direct') {
        try {
          const resp = await axios.get(config.portalUrl, {
            timeout: 15000,
            responseType: 'text',
            headers: { 'User-Agent': 'Mozilla/5.0' },
          });
          const html = resp.data;
          const linkRegex = /href="([^"]*Price[^"]*\.gz[^"]*)"/g;
          let match;
          while ((match = linkRegex.exec(html)) !== null) {
            let fileUrl = match[1].replace(/&amp;/g, '&');
            if (!fileUrl.startsWith('http')) {
              fileUrl = `${config.portalUrl}${fileUrl}`;
            }
            if (!fileUrl.includes('Promo') && !files.includes(fileUrl)) {
              files.push(fileUrl);
            }
          }
        } catch (err) {
          console.log(`html-direct fallback failed for ${chainKey}: ${err.message}`);
        }
      } else if (config.type === 'bina') {
        try {
          const url = `${config.portalUrl}/MainIO_Hok.aspx?_=${config.chainCode}&wReshet=&WFileType=&WDate=&WStore=`;
          const resp = await axios.get(url, {
            timeout: 15000,
            responseType: 'json',
            headers: { 'User-Agent': 'Mozilla/5.0' },
          });
          const items = resp.data;
          if (Array.isArray(items)) {
            for (const item of items) {
              if (item.FileNm && item.FileNm.startsWith('Price') && !item.FileNm.includes('Promo')) {
                const fileUrl = `https://superbareket.binaprojects.com/Download/${item.FileNm}`;
                if (!files.includes(fileUrl)) files.push(fileUrl);
              }
            }
          }
        } catch (err) {
          console.log(`bina fallback failed for ${chainKey}: ${err.message}`);
        }
      } else if (config.type === 'publishprice-api') {
        try {
          const resp = await axios.get(`${config.portalUrl}/api/`, {
            timeout: 30000,
            responseType: 'json',
            headers: { 'User-Agent': 'Mozilla/5.0' },
          });
          const fileList = resp.data;
          if (Array.isArray(fileList)) {
            for (const fileUrl of fileList) {
              if (fileUrl.includes('Price') && !fileUrl.includes('Promo') && !files.includes(fileUrl)) {
                files.push(fileUrl);
              }
            }
          }
        } catch (err) {
          console.log(`publishprice-api fallback failed for ${chainKey}: ${err.message}`);
        }
      }
      console.log(`[${chainKey}] Fallback found ${files.length} files`);
    }

    console.log(`[${chainKey}] Total files found: ${files.length}`);

    // Limit files (0 = unlimited)
    if (maxFiles > 0) {
      files = files.slice(0, maxFiles);
    }

    let productsAdded = 0;
    let pricesUpdated = 0;
    let cachedUserId = null;

    for (const fileUrl of files) {
      try {
        console.log(`[${chainKey}] Downloading: ${fileUrl}`);
        let xmlData;
        if (config.type === 'ftp') {
          xmlData = await downloadAndParseFtpFile(config, fileUrl);
        } else {
          xmlData = await downloadAndParseGzXml(fileUrl);
        }

        if (fileType === 'PriceFull' || fileType === 'Price') {
          const items = parsePriceItems(xmlData);
          console.log(`[${chainKey}] Parsed ${items.length} price items from ${fileUrl}`);

          for (const item of items) {
            const product = await findOrCreateProduct(item);
            if (!product) continue;

            if (product.createdAt > new Date(Date.now() - 60000)) {
              productsAdded++;
            }

            // Save price history
            await prisma.priceHistory.create({
              data: {
                productId: product.id,
                chainId: chain.id,
                regularPrice: item.price,
              },
            });

            // Update or create verified price from scraper
            const existingPrice = await prisma.price.findFirst({
              where: {
                productId: product.id,
                chainId: chain.id,
                status: 'VERIFIED',
              },
              orderBy: { createdAt: 'desc' },
            });

            if (existingPrice) {
              if (existingPrice.regularPrice !== item.price) {
                await prisma.price.update({
                  where: { id: existingPrice.id },
                  data: { regularPrice: item.price },
                });
                pricesUpdated++;
              }
            } else {
              // Need a user for uploadedBy — cache the lookup
              if (!cachedUserId) {
                const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
                if (!admin) {
                  const anyUser = await prisma.user.findFirst();
                  cachedUserId = anyUser?.id;
                } else {
                  cachedUserId = admin.id;
                }
              }
              if (cachedUserId) {
                await prisma.price.create({
                  data: {
                    productId: product.id,
                    chainId: chain.id,
                    regularPrice: item.price,
                    status: 'VERIFIED',
                    verifications: 99,
                    verifiedAt: new Date(),
                    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
                    uploadedBy: cachedUserId,
                  },
                });
                pricesUpdated++;
              }
            }

            // Batch every 500 items to avoid memory issues
            if (pricesUpdated % 500 === 0 && pricesUpdated > 0) {
              console.log(`[${chainKey}] Processed ${pricesUpdated} prices...`);
            }
          }
        } else if (fileType === 'PromosFull' || fileType === 'Promos') {
          const promos = parsePromoItems(xmlData);

          for (const promo of promos) {
            const product = await prisma.product.findUnique({
              where: { barcode: promo.barcode },
            });

            if (product) {
              const existingPrice = await prisma.price.findFirst({
                where: {
                  productId: product.id,
                  chainId: chain.id,
                  status: 'VERIFIED',
                },
                orderBy: { createdAt: 'desc' },
              });

              if (existingPrice && promo.salePrice) {
                await prisma.price.update({
                  where: { id: existingPrice.id },
                  data: {
                    salePrice: promo.salePrice,
                    saleType: 'FIXED',
                    saleEndDate: promo.endDate ? new Date(promo.endDate) : null,
                  },
                });
                pricesUpdated++;
              }
            }
          }
        }
      } catch (err) {
        console.error(`[${chainKey}] Failed to download/parse file ${fileUrl}: ${err.message}`);
        if (err.response) {
          console.error(`[${chainKey}] HTTP ${err.response.status} from ${fileUrl}`);
        }
      }
    }

    await prisma.scraperJob.update({
      where: { id: job.id },
      data: {
        status: 'COMPLETED',
        filesFound: files.length,
        productsAdded,
        pricesUpdated,
        completedAt: new Date(),
      },
    });

    return {
      jobId: job.id,
      chain: config.name,
      filesProcessed: files.length,
      productsAdded,
      pricesUpdated,
    };
  } catch (err) {
    await prisma.scraperJob.update({
      where: { id: job.id },
      data: {
        status: 'FAILED',
        error: err.message,
        completedAt: new Date(),
      },
    });
    throw err;
  }
}

/**
 * Scrape all chains
 */
async function scrapeAllChains(options = {}) {
  const results = [];
  const chains = Object.keys(CHAIN_CONFIGS);

  for (const chainKey of chains) {
    try {
      console.log(`Scraping ${chainKey}...`);
      const result = await scrapeChain(chainKey, options);
      results.push(result);
    } catch (err) {
      console.error(`Failed to scrape ${chainKey}: ${err.message}`);
      results.push({
        chain: CHAIN_CONFIGS[chainKey].name,
        error: err.message,
      });
    }
  }

  return results;
}

module.exports = {
  CHAIN_CONFIGS,
  scrapeChain,
  scrapeAllChains,
  parsePriceItems,
  parsePromoItems,
  findOrCreateProduct,
  guessCategory,
  generateImageUrl,
  ensureChain,
};
