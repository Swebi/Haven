import { UnrecoverableError, Worker, type Job } from 'bullmq';
import { env, isAiTaggingEnabled } from './env.js';
import { AiTransientError } from './categorizer/llm-categorizer.js';
import { prisma } from './lib/prisma.js';
import { redactSensitive } from './parsers/index.js';
import {
  AI_QUEUE,
  AI_TAG_JOB,
  aiQueue,
  type AiTagData,
  type AiTagResult,
} from './queue/ai-queue.js';
import { runAiTagging } from './queue/ai-tag-job.js';
import { redisConnection } from './queue/connection.js';
import { runDemoSync } from './queue/demo-sync.js';
import { runRelink } from './queue/relink-job.js';
import { enqueueAllActiveUsers, runUserSync } from './queue/sync-job.js';
import {
  DEMO_SYNC_JOB,
  RELINK_JOB,
  SYNC_ALL_JOB,
  SYNC_QUEUE,
  SYNC_SCHEDULER_ID,
  SYNC_USER_JOB,
  enqueueUserSync,
  syncQueue,
  type RelinkData,
  type SyncJobData,
  type SyncJobResult,
  type SyncUserData,
} from './queue/sync-queue.js';

const worker = new Worker<SyncJobData, SyncJobResult>(
  SYNC_QUEUE,
  async (job) => {
    switch (job.name) {
      case SYNC_USER_JOB:
        return runUserSync(job as Job<SyncUserData>);
      case DEMO_SYNC_JOB:
        return runDemoSync(job as Job<SyncUserData>);
      case RELINK_JOB:
        return runRelink(job as Job<RelinkData>);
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
    `[sync] ${job?.name ?? 'job'} ${job?.id ?? ''} failed (attempt ${job?.attemptsMade ?? 0}): ${redactSensitive(err.message)}`,
  );
});
worker.on('error', (err) => {
  console.error('[sync] worker error:', redactSensitive(err.message));
});

// ai-tagging: one job at a time, and the job paces its model calls to AI_RPM, so all users
// together stay under the provider's per-minute cap.
const aiWorker = new Worker<AiTagData, AiTagResult>(
  AI_QUEUE,
  async (job) => {
    if (job.name !== AI_TAG_JOB) throw new UnrecoverableError(`Unknown job name "${job.name}".`);
    if (!isAiTaggingEnabled) return { vendors: 0, tagged: 0 };
    const owner = await prisma.user.findUnique({
      where: { id: job.data.userId },
      select: { isDemo: true },
    });
    // The demo never sends merchants to a model. A stray job is a no-op.
    if (owner?.isDemo) return { vendors: 0, tagged: 0 };
    return runAiTagging(job);
  },
  { connection: redisConnection, concurrency: 1 },
);
aiWorker.on('completed', (job) => {
  console.log(`[ai] ${job.name} ${job.id ?? ''} completed`, job.returnvalue);
});
aiWorker.on('failed', (job, err) => {
  const reason = err instanceof AiTransientError ? err.message : redactSensitive(err.message);
  console.warn(
    `[ai] ${job?.name ?? 'job'} ${job?.id ?? ''} failed (attempt ${job?.attemptsMade ?? 0}): ${reason}`,
  );
});
aiWorker.on('error', (err) => {
  console.error('[ai] worker error:', redactSensitive(err.message));
});

await syncQueue.upsertJobScheduler(
  SYNC_SCHEDULER_ID,
  { every: env.SYNC_INTERVAL_HOURS * 60 * 60 * 1000 },
  { name: SYNC_ALL_JOB, data: {}, opts: { attempts: 1 } },
);
console.log(
  `Haven worker running: queues "${SYNC_QUEUE}" and "${AI_QUEUE}" (ai ${isAiTaggingEnabled ? `on, ${env.AI_MODEL}` : 'off'}), scheduled sync every ${env.SYNC_INTERVAL_HOURS}h.`,
);

async function shutdown(signal: string): Promise<void> {
  console.log(`[sync] ${signal} received, finishing current jobs…`);
  await Promise.all([worker.close(), aiWorker.close()]);
  await Promise.all([syncQueue.close(), aiQueue.close()]);
  await prisma.$disconnect();
  process.exit(0);
}
process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
