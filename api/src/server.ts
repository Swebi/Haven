import { env } from './env.js';
import { createApp } from './app.js';
import { warmPool } from './lib/prisma.js';
import { seedSystemCategories } from './services/seed-categories.js';

const seeded = await seedSystemCategories();
console.log(
  `Categories synced: ${seeded.created} created, ${seeded.updated} updated, ${seeded.archived} archived.`,
);

await warmPool();

const app = createApp();
app.listen(env.PORT, () => {
  console.log(`Haven API listening on http://localhost:${env.PORT}`);
});
