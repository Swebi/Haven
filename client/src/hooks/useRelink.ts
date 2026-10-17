import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { RelinkStatus } from '@/lib/types';

const POLL_MS = 2000;
const isRunning = (s: RelinkStatus | null) => s?.state === 'waiting' || s?.state === 'active';

/**
 * The relink-accounts job ("rescan old emails for cards"). Same shape as useSync: polls
 * /sync/relink/status every 2s while it runs and calls onFinish once when it ends.
 */
export function useRelink(onFinish: (status: RelinkStatus) => void) {
  const [status, setStatus] = useState<RelinkStatus | null>(null);
  const [watching, setWatching] = useState(false);
  const onFinishRef = useRef(onFinish);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  // Pick up a rescan that was already running when the page loaded.
  useEffect(() => {
    let cancelled = false;
    api<RelinkStatus>('/sync/relink/status').then(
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
      api<RelinkStatus>('/sync/relink/status').then(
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

  const start = useCallback(async () => {
    const s = await api<RelinkStatus>('/sync/relink', { method: 'POST' });
    setStatus(s);
    setWatching(true);
  }, []);

  return { status, running: watching || isRunning(status), start };
}
