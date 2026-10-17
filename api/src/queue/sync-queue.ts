import { Queue, type Job } from 'bullmq';
import { redisConnection } from './connection.js';

export const SYNC_QUEUE = 'gmail-sync';
export const SYNC_USER_JOB = 'sync-user';
export const SYNC_ALL_JOB = 'sync-all-users';
export const SYNC_SCHEDULER_ID = 'sync-all-users-every-n-hours';

export interface SyncUserData {
  userId: string;
  /** YYYY-MM to (re)scan a single month, or null for an incremental sync. */
  month: string | null;
}
export type SyncAllData = Record<string, never>;
export type SyncJobData = SyncUserData | SyncAllData;

export interface SyncResult {
  stored: number;
  unparsed: number;
  skipped: number;
}

/** Real job progress, reported by the worker. Never a guessed percentage. */
export interface SyncProgress {
  /** "listing" while Gmail is searched, "reading" while emails are fetched and stored. */
  phase: 'listing' | 'reading';
  /** Fresh emails found to import. Zero until the search finishes. */
  found: number;
  /** Fresh emails read so far. */
  processed: number;
}

export const syncQueue = new Queue<SyncJobData, SyncResult | { enqueued: number }>(SYNC_QUEUE, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 4,
    backoff: { type: 'exponential', delay: 15_000 },
    // Finished jobs are kept so /api/sync/status can report the last result; the next
    // enqueue for the same user replaces it. Old ones are trimmed by count.
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 1000 },
  },
});

/** One deterministic id per user, so repeated clicks cannot pile up duplicate jobs. */
export function syncJobId(userId: string): string {
  return `sync-user-${userId}`;
}

const PENDING_STATES = new Set(['waiting', 'active', 'delayed', 'prioritized', 'waiting-children']);

/**
 * Enqueue a sync for a user unless one is already waiting or running.
 * A finished job under the same id is removed first so the id can be reused.
 */
export async function enqueueUserSync(
  userId: string,
  month: string | null = null,
): Promise<{ job: Job; alreadyQueued: boolean }> {
  const id = syncJobId(userId);
  const existing = await syncQueue.getJob(id);
  if (existing) {
    const state = await existing.getState();
    if (PENDING_STATES.has(state)) return { job: existing, alreadyQueued: true };
    await existing.remove();
  }
  const job = await syncQueue.add(SYNC_USER_JOB, { userId, month }, { jobId: id });
  return { job, alreadyQueued: false };
}
