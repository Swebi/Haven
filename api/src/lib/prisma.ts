import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { env } from '../env.js';

import { perfEnabled, recordQuery } from '../middleware/perf-timing.js';

export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
  // TEMPORARY (performance pass): query timing, only with HAVEN_PERF=1.
  ...(perfEnabled ? { log: [{ emit: 'event' as const, level: 'query' as const }] } : {}),
});
if (perfEnabled) {
  (prisma as unknown as { $on: (e: 'query', cb: (q: { duration: number; query: string }) => void) => void }).$on(
    'query',
    (q) => {
      recordQuery(q.duration, q.query);
    },
  );
}

export { Prisma } from '../generated/prisma/client.js';
