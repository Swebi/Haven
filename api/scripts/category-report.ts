import 'dotenv/config';
import { prisma } from '../src/lib/prisma.js';

/** Prints what the free-text to Category migration did. Reads "CategoryMigrationLog". */
async function main(): Promise<void> {
  const rows = await prisma.categoryMigrationLog.findMany({ orderBy: { legacyName: 'asc' } });
  if (rows.length === 0) {
    console.log('No migration log rows: there were no tagged payments or vendor rules to migrate.');
    return;
  }
  const cats = await prisma.category.findMany({
    where: { id: { in: rows.map((r) => r.categoryId) } },
  });
  const byId = new Map(cats.map((c) => [c.id, c]));
  const matched = rows.filter((r) => r.matched);
  const created = rows.filter((r) => !r.matched);
  console.log(`matched ${matched.length}, created ${created.length} custom categories`);
  for (const r of rows) {
    const c = byId.get(r.categoryId);
    console.log(
      `  ${r.matched ? 'matched' : 'created'}  "${r.legacyName}" -> ${c?.slug ?? r.categoryId}` +
        `  (${r.txnCount} payments, ${r.ruleCount} vendor rules)`,
    );
  }
  if (created.length > 0) console.log(`custom: ${created.map((r) => r.legacyName).join(', ')}`);
  console.log('Wrong match? Re-tag in the app. The old names stay in CategoryMigrationLog.');
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
