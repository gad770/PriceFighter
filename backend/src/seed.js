const prisma = require('./db');

async function main() {
  console.log('Seeding database...');

  // Create admin user
  const admin = await prisma.user.upsert({
    where: { phone: '0500000000' },
    update: {},
    create: {
      phone: '0500000000',
      displayName: 'מנהל ראשי',
      role: 'ADMIN',
      reputation: 1000,
    },
  });

  // Create sample chains
  const chains = [
    { name: 'רמי לוי', category: 'FOOD', address: 'ירושלים, רחוב הרצל 1', lat: 31.7857, lng: 35.2007 },
    { name: 'שופרסל', category: 'FOOD', address: 'תל אביב, רחוב אבן גבירול 50', lat: 31.7683, lng: 35.2137 },
    { name: 'מגה בעיר', category: 'FOOD', address: 'פתח תקווה, רחוב הרצל 25', lat: 32.0853, lng: 34.7818 },
    { name: 'ויקטורי', category: 'FOOD', address: 'חיפה, רחוב הנביאים 30', lat: 32.8156, lng: 34.9892 },
    { name: 'יינות ביתן', category: 'FOOD', address: 'ראשון לציון, רחוב הרצל 100', lat: 31.9736, lng: 34.7925 },
  ];

  for (const c of chains) {
    await prisma.chain.create({
      data: {
        ...c,
        createdBy: admin.id,
        isVerified: true,
        description: `רשת ${c.name} — מבחר מוצרים במחירים תחרותיים`,
      },
    });
  }

  // Create sample products
  const products = [
    { barcode: '729000001001', name: 'חלב תנובה 3% 1 ליטר', category: 'חלב', unitSize: '1 ליטר', brand: 'תנובה' },
    { barcode: '729000001002', name: 'לחם אחיד 750 גרם', category: 'לחם', unitSize: '750 גרם', brand: 'אנגל' },
    { barcode: '729000001003', name: 'ביצים חומות 12 יח', category: 'חלב', unitSize: "12 יח'", brand: 'טובה' },
    { barcode: '729000001004', name: 'קוקה קולה 1.5 ליטר', category: 'משקאות', unitSize: '1.5 ליטר', brand: 'קוקה קולה' },
    { barcode: '729000001005', name: 'אורז בסמטי 1 ק"ג', category: 'דגנים', unitSize: '1 ק"ג', brand: 'סודש' },
    { barcode: '729000001006', name: 'שמן קנולה 1.5 ליטר', category: 'שימורים', unitSize: '1.5 ליטר', brand: 'סופר' },
    { barcode: '729000001007', name: 'פסטה פנה 500 גרם', category: 'דגנים', unitSize: '500 גרם', brand: 'ברילה' },
    { barcode: '729000001008', name: 'יוגורט פעיל 150 גרם', category: 'חלב', unitSize: '150 גרם', brand: 'יעל' },
  ];

  for (const p of products) {
    await prisma.product.create({ data: p });
  }

  // Create sample verified prices
  const allChains = await prisma.chain.findMany();
  const allProducts = await prisma.product.findMany();

  const samplePrices = [
    { productIdx: 0, chainIdx: 0, regular: 4.50, sale: null },
    { productIdx: 0, chainIdx: 1, regular: 4.90, sale: 3.90 },
    { productIdx: 0, chainIdx: 2, regular: 4.80, sale: null },
    { productIdx: 1, chainIdx: 0, regular: 6.80, sale: null },
    { productIdx: 1, chainIdx: 1, regular: 7.20, sale: null },
    { productIdx: 1, chainIdx: 2, regular: 7.10, sale: 5.90 },
    { productIdx: 2, chainIdx: 0, regular: 11.90, sale: null },
    { productIdx: 2, chainIdx: 1, regular: 12.90, sale: null },
    { productIdx: 2, chainIdx: 3, regular: 13.10, sale: 10.90 },
    { productIdx: 3, chainIdx: 0, regular: 8.90, sale: 6.90 },
    { productIdx: 3, chainIdx: 1, regular: 9.50, sale: null },
    { productIdx: 3, chainIdx: 4, regular: 9.90, sale: null },
    { productIdx: 4, chainIdx: 0, regular: 12.90, sale: null },
    { productIdx: 4, chainIdx: 2, regular: 13.50, sale: 10.90 },
    { productIdx: 5, chainIdx: 1, regular: 18.90, sale: null },
    { productIdx: 5, chainIdx: 3, regular: 19.90, sale: 15.90 },
    { productIdx: 6, chainIdx: 0, regular: 5.90, sale: null },
    { productIdx: 6, chainIdx: 2, regular: 6.50, sale: 4.90 },
    { productIdx: 7, chainIdx: 1, regular: 3.20, sale: null },
    { productIdx: 7, chainIdx: 4, regular: 3.50, sale: 2.90 },
  ];

  for (const sp of samplePrices) {
    await prisma.price.create({
      data: {
        productId: allProducts[sp.productIdx].id,
        chainId: allChains[sp.chainIdx].id,
        regularPrice: sp.regular,
        salePrice: sp.sale,
        saleType: sp.sale ? 'FIXED' : null,
        uploadedBy: admin.id,
        status: 'VERIFIED',
        verifications: 4,
        verifiedAt: new Date(),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        storeLat: allChains[sp.chainIdx].lat,
        storeLng: allChains[sp.chainIdx].lng,
      },
    });
  }

  // Create official product list
  const list = await prisma.productList.create({
    data: {
      name: 'סל מזון בסיסי',
      description: 'מוצרי יסוד למעקב שבועי',
      type: 'OFFICIAL',
      createdBy: admin.id,
    },
  });

  for (const p of allProducts.slice(0, 5)) {
    await prisma.productListItem.create({
      data: { listId: list.id, productId: p.id, votes: 10 },
    });
  }

  // Create sample deals
  const sampleDeals = [
    {
      title: 'חלב תנובה 3% 1 ליטר ב-3.90₪ במקום 4.90₪',
      description: 'מבצע סוף שבוע ברמי לוי! חלב תנובה 3% במחיר מיוחד. מוגבל למלאי.',
      dealType: 'SALE',
      category: 'food',
      businessName: 'רמי לוי שוק הכרמל',
      businessAddress: 'ירושלים, רחוב הרצל 1',
      businessLat: 31.7857,
      businessLng: 35.2007,
      regularPrice: 4.90,
      salePrice: 3.90,
      discountPercent: 20,
      endDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      reportCount: 5,
      isHot: true,
      isVerified: true,
    },
    {
      title: '1+1 על כל מוצרי חברת קוקה קולה',
      description: 'קנה אחד קבל אחד חינם על כל משקאות קוקה קולה 1.5 ליטר. בכל סניפי שופרסל.',
      dealType: 'ONE_PLUS_ONE',
      category: 'food',
      businessName: 'שופרסל',
      businessAddress: 'תל אביב, אבן גבירול 50',
      businessLat: 31.7683,
      businessLng: 35.2137,
      regularPrice: 9.50,
      salePrice: 4.75,
      discountPercent: 50,
      endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      reportCount: 8,
      isHot: true,
      isVerified: true,
    },
    {
      title: 'מבצע סגירת מדף במגה בעיר - עד 70% הנחה',
      description: 'מדף סגירה ענק! מוצרים בהנחה של עד 70%. כולל דגנים, רטבים, שימורים. מוגבל למלאי.',
      dealType: 'CLEARANCE',
      category: 'food',
      businessName: 'מגה בעיר',
      businessAddress: 'פתח תקווה, הרצל 25',
      businessLat: 32.0853,
      businessLng: 34.7818,
      discountPercent: 70,
      endDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000),
      reportCount: 3,
      isHot: true,
      isVerified: true,
    },
    {
      title: 'מחיר מועדון: אורז בסמטי 1 ק"ג ב-10.90₪',
      description: 'מחיר מועדון אקסטרה לחברי מועדון ויקטורי בלבד. אורז בסמטי סודש 1 ק"ג.',
      dealType: 'CLUB_PRICE',
      category: 'food',
      businessName: 'ויקטורי',
      businessAddress: 'חיפה, הנביאים 30',
      businessLat: 32.8156,
      businessLng: 34.9892,
      regularPrice: 13.50,
      salePrice: 10.90,
      discountPercent: 19,
      endDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      reportCount: 2,
      isHot: false,
      isVerified: false,
    },
    {
      title: 'מבצע בזק: שמן קנולה 1.5 ליטר ב-15.90₪',
      description: 'מבצע בזק 24 שעות בלבד! שמן קנולה סופר 1.5 ליטר. מוגבל ל-3 יחידות ללקוח.',
      dealType: 'FLASH_SALE',
      category: 'food',
      businessName: 'יינות ביתן',
      businessAddress: 'ראשון לציון, הרצל 100',
      businessLat: 31.9736,
      businessLng: 34.7925,
      regularPrice: 19.90,
      salePrice: 15.90,
      discountPercent: 20,
      endDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000),
      reportCount: 12,
      isHot: true,
      isVerified: true,
    },
  ];

  for (const deal of sampleDeals) {
    await prisma.deal.create({
      data: {
        ...deal,
        uploadedBy: admin.id,
        status: 'ACTIVE',
        expiresAt: deal.endDate,
      },
    });
  }

  // Create sample Facebook source
  const fbSource = await prisma.facebookSource.create({
    data: {
      groupName: 'מכורים לאושר - מבצעים והנחות',
      groupUrl: 'https://www.facebook.com/groups/mekorim',
      isActive: true,
      scrapeInterval: 30,
    },
  });

  // Create sample FB posts
  const fbPosts = [
    {
      sourceId: fbSource.id,
      postId: 'fb_001',
      postUrl: 'https://www.facebook.com/groups/mekorim/posts/001',
      authorName: 'שופרסל בלוגר',
      content: 'מבצע בשופרסל! חלב תנובה 1 ליטר ב-3.90₪ במקום 4.90₪. עד גמר המלאי. סניף אבן גבירול תל אביב.',
      imageUrl: null,
      postedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
    },
    {
      sourceId: fbSource.id,
      postId: 'fb_002',
      postUrl: 'https://www.facebook.com/groups/mekorim/posts/002',
      authorName: 'דנה דילים',
      content: 'סגירת מדף ענק במגה בעיר פתח תקווה! עד 70% הנחה על מוצרי מדף. רוצו לפני שנגמר!',
      imageUrl: null,
      postedAt: new Date(Date.now() - 5 * 60 * 60 * 1000),
    },
  ];

  for (const post of fbPosts) {
    await prisma.facebookPost.create({ data: post });
  }

  console.log('Seed completed!');
  console.log(`Created: 1 admin, ${chains.length} chains, ${products.length} products, ${samplePrices.length} prices, 1 list, ${sampleDeals.length} deals, 1 FB source, ${fbPosts.length} FB posts`);
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
