import type { ConnectionOptions } from 'bullmq';
import { env } from '../env.js';

/** BullMQ needs maxRetriesPerRequest: null so blocking worker commands are not cut short. */
export const redisConnection: ConnectionOptions = {
  url: env.REDIS_URL,
  maxRetriesPerRequest: null,
};
