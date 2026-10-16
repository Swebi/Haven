import { UnrecoverableError, Worker, type Job } from 'bullmq';
import { env } from './env.js';
import { prisma } from './lib/prisma.js';
import { redisConnection } from './queue/connection.js';
import { enqueueAllActiveUsers, runUserSync } from './queue/sync-job.js';
import {
  SYNC_ALL_JOB,
  SYNC_QUEUE,
  SYNC_SCHEDULER_ID,
  SYNC_USER_JOB,
  enqueueUserSync,
  syncQueue,
  type SyncJobData,
  type SyncResult,
  type SyncUserData,
} from './queue/sync-queue.js';

const worker = new Worker<SyncJobData, SyncResult | { enqueued: number }>(
  SYNC_QUEUE,
  async (job) => {
    switch (job.name) {
      case SYNC_USER_JOB:
        return runUserSync(job as Job<SyncUserData>);
      case SYNC_ALL_JOB:
        return enqueueAllActiveUsers((userId) => enqueueUserSync(userId));
      default:
        throw new UnrecoverableError(`Unknown job name "${job.name}".`);
    }
  },
  { connection: redisConnection, concurrency: 2 },
);

// Only ids, names and counts are logged. Never email content.
worker.on('completed', (job) => {
  console.log(`[sync] ${job.name} ${job.id ?? ''} completed`, job.returnvalue);
});
worker.on('failed', (job, err) => {
  console.warn(
    `[sync] ${job?.name ?? 'job'} ${job?.id ?? ''} failed (attempt ${job?.attemptsMade ?? 0}): ${err.message}`,
  );
});
worker.on('error', (err) => {
  console.error('[sync] worker error:', err.message);
});

await syncQueue.upsertJobScheduler(
  SYNC_SCHEDULER_ID,
  { every: env.SYNC_INTERVAL_HOURS * 60 * 60 * 1000 },
  { name: SYNC_ALL_JOB, data: {}, opts: { attempts: 1 } },
);
console.log(
  `Haven worker running: queue "${SYNC_QUEUE}", scheduled sync every ${env.SYNC_INTERVAL_HOURS}h.`,
);

async function shutdown(signal: string): Promise<void> {
  console.log(`[sync] ${signal} received, finishing current jobs…`);
  await worker.close();
  await syncQueue.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
