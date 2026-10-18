import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { env } from '../env.js';

import { perfEnabled, recordQuery } from '../middleware/perf-timing.js';

export const prisma = new PrismaClient({
  // One shared client per process. The dashboard fires about a dozen queries at once, so the
  // pool is sized to run them side by side. Idle connections stay open for 5 minutes (pg's
  // default is 10s), so a click after a pause does not pay for new connections.
  adapter: new PrismaPg({
    connectionString: env.DATABASE_URL,
    max: env.DATABASE_POOL_MAX,
    idleTimeoutMillis: 300_000,
  }),
  // TEMPORARY (performance pass): query timing, only with HAVEN_PERF=1.
  ...(perfEnabled ? { log: [{ emit: 'event' as const, level: 'query' as const }] } : {}),
});
if (perfEnabled) {
  (
    prisma as unknown as {
      $on: (e: 'query', cb: (q: { duration: number; query: string }) => void) => void;
    }
  ).$on('query', (q) => {
    recordQuery(q.duration, q.query);
  });
}

export { Prisma } from '../generated/prisma/client.js';

/** Opens the pool's connections up front, so the first page load does not pay for them. */
export async function warmPool(): Promise<void> {
  await Promise.all(
    Array.from({ length: env.DATABASE_POOL_MAX }, () => prisma.$queryRaw`SELECT 1`),
  );
}
