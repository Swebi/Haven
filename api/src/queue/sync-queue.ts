import { Queue, type Job } from 'bullmq';
import { redisConnection } from './connection.js';

export const SYNC_QUEUE = 'gmail-sync';
export const SYNC_USER_JOB = 'sync-user';
export const SYNC_ALL_JOB = 'sync-all-users';
export const SYNC_SCHEDULER_ID = 'sync-all-users-every-n-hours';
export const RELINK_JOB = 'relink-accounts';
/** Fictional sync for the shared demo. Same queue and job id, never a Gmail import. */
export const DEMO_SYNC_JOB = 'demo-sync';

export interface SyncUserData {
  userId: string;
  /** YYYY-MM to (re)scan a single month, or null for an incremental sync. */
  month: string | null;
}
export type SyncAllData = Record<string, never>;
export interface RelinkData {
  userId: string;
}
export type SyncJobData = SyncUserData | SyncAllData | RelinkData;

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

/**
 * relink-accounts progress and result: real counts. Only accountId is ever written.
 * `unlinked` = payments whose email carries no usable last 4 (or no longer exists in Gmail).
 */
export interface RelinkProgress {
  total: number;
  scanned: number;
  linked: number;
  unlinked: number;
}
export type RelinkResult = RelinkProgress;

export type SyncJobResult = SyncResult | RelinkResult | { enqueued: number };

export const syncQueue = new Queue<SyncJobData, SyncJobResult>(SYNC_QUEUE, {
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

/** One deterministic relink id per user, so it cannot double-run. No ":" (BullMQ). */
export function relinkJobId(userId: string): string {
  return `relink-accounts-${userId}`;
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

/** Queue the demo simulation unless one is already waiting or running. One try, no Gmail. */
export async function enqueueDemoSync(
  userId: string,
): Promise<{ job: Job; alreadyQueued: boolean }> {
  const id = syncJobId(userId);
  const existing = await syncQueue.getJob(id);
  if (existing) {
    const state = await existing.getState();
    if (PENDING_STATES.has(state)) return { job: existing, alreadyQueued: true };
    await existing.remove();
  }
  const job = await syncQueue.add(
    DEMO_SYNC_JOB,
    { userId, month: null },
    { jobId: id, attempts: 1 },
  );
  return { job, alreadyQueued: false };
}

/** Enqueue a relink for a user unless one is already waiting or running. */
export async function enqueueRelink(userId: string): Promise<{ job: Job; alreadyQueued: boolean }> {
  const id = relinkJobId(userId);
  const existing = await syncQueue.getJob(id);
  if (existing) {
    const state = await existing.getState();
    if (PENDING_STATES.has(state)) return { job: existing, alreadyQueued: true };
    await existing.remove();
  }
  const job = await syncQueue.add(RELINK_JOB, { userId }, { jobId: id });
  return { job, alreadyQueued: false };
}
