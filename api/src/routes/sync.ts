import { Router } from 'express';
import type { Job } from 'bullmq';
import { z } from 'zod';
import { HttpError } from '../lib/errors.js';
import { monthParam } from '../lib/month.js';
import { prisma } from '../lib/prisma.js';
import { currentUser } from '../middleware/auth.js';
import {
  enqueueUserSync,
  syncJobId,
  syncQueue,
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

async function describe(job: Job | undefined) {
  if (!job) {
    return {
      state: 'idle' as const,
      month: null,
      progress: 0,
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
    progress: typeof job.progress === 'number' ? job.progress : 0,
    result: state === 'completed' ? (job.returnvalue as SyncResult) : null,
    error: state === 'failed' ? job.failedReason : null,
    finishedAt: job.finishedOn ? new Date(job.finishedOn).toISOString() : null,
  };
}

const currentMonth = () => new Date().toISOString().slice(0, 7);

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
  const account = await prisma.googleAccount.findUnique({
    where: { userId: id },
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
  const { job, alreadyQueued } = await enqueueUserSync(id, month);
  res.status(alreadyQueued ? 200 : 202).json({ ...(await describe(job)), alreadyQueued });
});

syncRouter.get('/status', async (req, res) => {
  const { id } = currentUser(req);
  res.json(await describe(await syncQueue.getJob(syncJobId(id))));
});
