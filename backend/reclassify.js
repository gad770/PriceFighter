const { PrismaClient } = require("@prisma/client");
const p = new PrismaClient();
const s = require("./src/utils/scraper");

async function run() {
  const products = await p.product.findMany({ where: { category: "Other" } });
  console.log("Other: " + products.length);
  let u = 0;
  for (const pr of products) {
    const nc = s.guessCategory(pr.name);
    if (nc !== "Other") {
      await p.product.update({ where: { id: pr.id }, data: { category: nc } });
      u++;
    }
  }
  console.log("Reclassified: " + u);
  const cats = await p.product.groupBy({ by: ["category"], _count: true, orderBy: { _count: { category: "desc" } } });
  console.log(JSON.stringify(cats));
  await p.$disconnect();
}

run().catch(e => { console.error(e.message); process.exit(1); });
