import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { SyncStatus } from '@/lib/types';

const POLL_MS = 2000;
const isRunning = (s: SyncStatus | null) => s?.state === 'waiting' || s?.state === 'active';

/**
 * Sync job state for the current user. Polls /sync/status every 2s while a job is
 * waiting or running, and calls onFinish once when a job it watched completes or fails.
 */
export function useSync(onFinish: (status: SyncStatus) => void) {
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [watching, setWatching] = useState(false);
  const onFinishRef = useRef(onFinish);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  // Pick up a job that was already running when the page loaded (or after an OAuth redirect).
  useEffect(() => {
    let cancelled = false;
    api<SyncStatus>('/sync/status').then(
      (s) => {
        if (cancelled) return;
        setStatus(s);
        if (isRunning(s)) setWatching(true);
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!watching) return;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const poll = () => {
      api<SyncStatus>('/sync/status').then(
        (s) => {
          if (cancelled) return;
          setStatus(s);
          if (isRunning(s)) {
            timer = setTimeout(poll, POLL_MS);
          } else {
            setWatching(false);
            onFinishRef.current(s);
          }
        },
        () => {
          // Network blip: keep polling.
          if (!cancelled) timer = setTimeout(poll, POLL_MS);
        },
      );
    };
    timer = setTimeout(poll, POLL_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [watching]);

  const start = useCallback(async (month: string | null) => {
    const s = await api<SyncStatus>('/sync', { method: 'POST', body: { month } });
    setStatus(s);
    setWatching(true);
  }, []);

  /** Start watching a job the server enqueued on its own (after connecting Gmail). */
  const watch = useCallback(() => {
    setWatching(true);
  }, []);

  return { status, running: watching || isRunning(status), start, watch };
}
