import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { poll } from '@/lib/poll';
import type { SyncStatus } from '@/lib/types';

const POLL_MS = 2000;
const isRunning = (s: SyncStatus | null) => s?.state === 'waiting' || s?.state === 'active';

/**
 * Sync job state for the current user. `initial` is the job state the page loaded with (from
 * the dashboard), so a job that was already running (or one started by the OAuth redirect) is
 * picked up without a request of its own. Polls /sync/status every 2s only while a job is
 * waiting or running (paused while the tab is hidden), and calls onFinish once when a job it
 * watched completes or fails.
 */
export function useSync(onFinish: (status: SyncStatus) => void, initial: SyncStatus | null) {
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [watching, setWatching] = useState(false);
  const [seenInitial, setSeenInitial] = useState(false);
  const onFinishRef = useRef(onFinish);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  // Pick up a job that was already running when the page loaded (or after an OAuth redirect).
  if (!seenInitial && initial) {
    setSeenInitial(true);
    if (status === null) setStatus(initial);
    if (isRunning(initial)) setWatching(true);
  }

  useEffect(() => {
    if (!watching) return;
    let cancelled = false;
    const stop = poll((next) => {
      api<SyncStatus>('/sync/status').then(
        (s) => {
          if (cancelled) return;
          setStatus(s);
          if (isRunning(s)) {
            next();
          } else {
            setWatching(false);
            onFinishRef.current(s);
          }
        },
        () => {
          // Network blip: keep polling.
          if (!cancelled) next();
        },
      );
    }, POLL_MS);
    return () => {
      cancelled = true;
      stop();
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
