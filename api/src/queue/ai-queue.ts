import { Queue, type Job } from 'bullmq';
import { redisConnection } from './connection.js';

export const AI_QUEUE = 'ai-tagging';
export const AI_TAG_JOB = 'ai-tag-user';

export interface AiTagData {
  userId: string;
}

/** Real progress, in vendors (not payments). */
export interface AiTagProgress {
  total: number;
  processed: number;
  tagged: number;
}

export interface AiTagResult {
  /** Vendors sent to the model. */
  vendors: number;
  /** Payments that got a category. */
  tagged: number;
}

export const aiQueue = new Queue<AiTagData, AiTagResult>(AI_QUEUE, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 4,
    backoff: { type: 'exponential', delay: 30_000 },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 1000 },
  },
});

/** One deterministic id per user. No ":" (BullMQ). */
export function aiTagJobId(userId: string): string {
  return `ai-tag-user-${userId}`;
}

const PENDING_STATES = new Set(['waiting', 'active', 'delayed', 'prioritized', 'waiting-children']);

/** Enqueue AI tagging for a user unless a run is already waiting or running. */
export async function enqueueAiTagging(
  userId: string,
): Promise<{ job: Job; alreadyQueued: boolean }> {
  const id = aiTagJobId(userId);
  const existing = await aiQueue.getJob(id);
  if (existing) {
    const state = await existing.getState();
    if (PENDING_STATES.has(state)) return { job: existing, alreadyQueued: true };
    await existing.remove();
  }
  const job = await aiQueue.add(AI_TAG_JOB, { userId }, { jobId: id });
  return { job, alreadyQueued: false };
}
