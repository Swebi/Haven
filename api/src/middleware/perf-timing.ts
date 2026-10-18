// TEMPORARY profiling instrumentation for the performance pass. Only active with HAVEN_PERF=1.
// Removed again in the last phase; see CLAUDE.md "Performance".
import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

export const perfEnabled = process.env.HAVEN_PERF === '1';

interface PerfStore {
  queries: number;
  queryMs: number;
}
export const perfStore = new AsyncLocalStorage<PerfStore>();

/** Called by the Prisma query event: adds to the current request's totals, flags slow ones. */
export function recordQuery(durationMs: number, sql: string): void {
  const store = perfStore.getStore();
  if (store) {
    store.queries += 1;
    store.queryMs += durationMs;
  }
  if (durationMs > 50) {
    console.log(`[perf] SLOW QUERY ${durationMs}ms ${sql.replace(/\s+/g, ' ').slice(0, 220)}`);
  }
}

export function perfTiming(req: Request, res: Response, next: NextFunction): void {
  const start = process.hrtime.bigint();
  const store: PerfStore = { queries: 0, queryMs: 0 };
  let bytes = 0;
  const write = res.write.bind(res) as (...args: unknown[]) => boolean;
  const end = res.end.bind(res) as (...args: unknown[]) => Response;
  const count = (chunk: unknown) => {
    if (typeof chunk === 'string') bytes += Buffer.byteLength(chunk);
    else if (chunk instanceof Uint8Array) bytes += chunk.byteLength;
  };
  const ms = () => Number(process.hrtime.bigint() - start) / 1e6;
  const writeHead = res.writeHead.bind(res) as (...args: unknown[]) => Response;
  (res as unknown as { writeHead: (...args: unknown[]) => Response }).writeHead = (
    ...args: unknown[]
  ) => {
    if (!res.headersSent) {
      res.setHeader(
        'Server-Timing',
        `app;dur=${ms().toFixed(1)}, db;dur=${store.queryMs.toFixed(1)};desc="${store.queries} queries"`,
      );
    }
    return writeHead(...args);
  };
  (res as unknown as { write: (...args: unknown[]) => boolean }).write = (...args: unknown[]) => {
    count(args[0]);
    return write(...args);
  };
  (res as unknown as { end: (...args: unknown[]) => Response }).end = (...args: unknown[]) => {
    if (typeof args[0] !== 'function') count(args[0]);
    return end(...args);
  };
  res.on('finish', () => {
    const route = `${req.baseUrl}${(req.route as { path?: string } | undefined)?.path ?? ''}`;
    console.log(
      `[perf] ${req.method} ${route || req.path} ${res.statusCode} ${ms().toFixed(1)}ms ${bytes}B db=${store.queryMs.toFixed(1)}ms/${store.queries}q`,
    );
  });
  perfStore.run(store, next);
}
