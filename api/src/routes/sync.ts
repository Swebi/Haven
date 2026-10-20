import { Router } from 'express';
import type { Job } from 'bullmq';
import { z } from 'zod';
import { env } from '../env.js';
import { HttpError } from '../lib/errors.js';
import { currentMonth, monthParam } from '../lib/month.js';
import { prisma } from '../lib/prisma.js';
import { currentUser } from '../middleware/auth.js';
import { demoForbidden, isDemoUser } from '../services/demo-user.js';
import { aiQueue, aiTagJobId, type AiTagProgress, type AiTagResult } from '../queue/ai-queue.js';
import {
  enqueueDemoSync,
  enqueueRelink,
  enqueueUserSync,
  relinkJobId,
  syncJobId,
  syncQueue,
  type RelinkProgress,
  type SyncProgress,
  type SyncResult,
  type SyncUserData,
} from '../queue/sync-queue.js';

type PublicState = 'idle' | 'waiting' | 'active' | 'completed' | 'failed';

function toPublicState(state: string): PublicState {
  switch (state) {
    case 'active':
    case 'completed':
    case 'failed':
      return state;
    case 'waiting':
    case 'delayed': // includes "waiting to retry after a transient error"
    case 'prioritized':
    case 'waiting-children':
      return 'waiting';
    default:
      return 'idle';
  }
}

/** Older jobs stored a bare percentage; anything that is not the progress object reads as none. */
function toProgress(raw: Job['progress']): SyncProgress | null {
  if (typeof raw !== 'object') return null;
  const { phase, found, processed } = raw as Partial<SyncProgress>;
  if ((phase !== 'listing' && phase !== 'reading') || typeof found !== 'number') return null;
  return { phase, found, processed: typeof processed === 'number' ? processed : 0 };
}

async function describe(job: Job | undefined) {
  if (!job) {
    return {
      state: 'idle' as const,
      month: null,
      progress: null,
      result: null,
      error: null,
      finishedAt: null,
    };
  }
  const state = toPublicState(await job.getState());
  const data = job.data as SyncUserData;
  return {
    state,
    month: data.month,
    progress: toProgress(job.progress),
    result: state === 'completed' ? (job.returnvalue as SyncResult) : null,
    error: state === 'failed' ? job.failedReason : null,
    finishedAt: job.finishedOn ? new Date(job.finishedOn).toISOString() : null,
  };
}

function toRelinkProgress(raw: Job['progress']): RelinkProgress | null {
  if (typeof raw !== 'object') return null;
  const p = raw as Partial<RelinkProgress>;
  const n = (v: unknown) => (typeof v === 'number' ? v : 0);
  return { total: n(p.total), scanned: n(p.scanned), linked: n(p.linked), unlinked: n(p.unlinked) };
}

/** relink-accounts status: real counts only. */
async function describeRelink(job: Job | undefined) {
  if (!job) {
    return { state: 'idle' as const, progress: null, result: null, error: null, finishedAt: null };
  }
  const state = toPublicState(await job.getState());
  return {
    state,
    progress: toRelinkProgress(job.progress),
    result: state === 'completed' ? (job.returnvalue as RelinkProgress) : null,
    error: state === 'failed' ? job.failedReason : null,
    finishedAt: job.finishedOn ? new Date(job.finishedOn).toISOString() : null,
  };
}

function toAiProgress(raw: Job['progress']): AiTagProgress | null {
  if (typeof raw !== 'object') return null;
  const p = raw as Partial<AiTagProgress>;
  const n = (v: unknown) => (typeof v === 'number' ? v : 0);
  return { total: n(p.total), processed: n(p.processed), tagged: n(p.tagged) };
}

/** ai-tagging status: real counts only, in vendors. */
async function describeAi(job: Job | undefined) {
  if (!job) {
    return { state: 'idle' as const, progress: null, result: null, error: null, finishedAt: null };
  }
  const state = toPublicState(await job.getState());
  return {
    state,
    progress: toAiProgress(job.progress),
    result: state === 'completed' ? (job.returnvalue as AiTagResult) : null,
    error: state === 'failed' ? job.failedReason : null,
    finishedAt: job.finishedOn ? new Date(job.finishedOn).toISOString() : null,
  };
}

async function requireHealthyGmail(userId: string): Promise<void> {
  const account = await prisma.googleAccount.findUnique({
    where: { userId },
    select: { status: true },
  });
  if (!account) throw new HttpError(409, 'Connect Gmail before syncing.', 'not_connected');
  if (account.status === 'NEEDS_RECONNECT') {
    throw new HttpError(
      409,
      'Gmail access expired. Reconnect Gmail to sync again.',
      'needs_reconnect',
    );
  }
}

const syncBody = z
  .object({
    month: monthParam
      .refine((m) => m <= currentMonth(), 'You cannot sync a month that has not happened yet.')
      .nullish(),
  })
  .optional();

export const syncRouter = Router();

syncRouter.post('/', async (req, res) => {
  const { id } = currentUser(req);
  const month = syncBody.parse(req.body)?.month ?? null;
  if (await isDemoUser(id)) {
    if (!env.DEMO_ENABLED) throw new HttpError(404, 'The demo is not available.', 'demo_disabled');
    const { job, alreadyQueued } = await enqueueDemoSync(id);
    res.status(alreadyQueued ? 200 : 202).json({ ...(await describe(job)), alreadyQueued });
    return;
  }
  await requireHealthyGmail(id);
  const { job, alreadyQueued } = await enqueueUserSync(id, month);
  res.status(alreadyQueued ? 200 : 202).json({ ...(await describe(job)), alreadyQueued });
});

/** The user's sync job, as `GET /api/sync/status` reports it. */
export async function syncStatusFor(userId: string) {
  return describe(await syncQueue.getJob(syncJobId(userId)));
}

/** The user's ai-tagging job, as `GET /api/sync/ai/status` reports it. */
export async function aiStatusFor(userId: string) {
  return describeAi(await aiQueue.getJob(aiTagJobId(userId)));
}

syncRouter.get('/status', async (req, res) => {
  const { id } = currentUser(req);
  res.json(await syncStatusFor(id));
});

/** Re-read old emails to link payments to their account or card. One job per user at a time. */
syncRouter.post('/relink', async (req, res) => {
  const { id } = currentUser(req);
  if (await isDemoUser(id)) throw demoForbidden();
  await requireHealthyGmail(id);
  const { job, alreadyQueued } = await enqueueRelink(id);
  res.status(alreadyQueued ? 200 : 202).json({ ...(await describeRelink(job)), alreadyQueued });
});

syncRouter.get('/relink/status', async (req, res) => {
  const { id } = currentUser(req);
  res.json(await describeRelink(await syncQueue.getJob(relinkJobId(id))));
});

syncRouter.get('/ai/status', async (req, res) => {
  const { id } = currentUser(req);
  res.json(await aiStatusFor(id));
});
