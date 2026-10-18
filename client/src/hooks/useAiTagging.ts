import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { AiTagStatus } from '@/lib/types';

const POLL_MS = 3000;
const isRunning = (s: AiTagStatus | null) => s?.state === 'waiting' || s?.state === 'active';

/**
 * The background ai-tagging job that a sync enqueues. Silent: no stage, no jokes. Call
 * watch() after a sync finishes; it polls /sync/ai/status every 3s while the job runs and
 * calls onFinish once when it ends.
 */
export function useAiTagging(onFinish: (status: AiTagStatus) => void) {
  const [watching, setWatching] = useState(false);
  const onFinishRef = useRef(onFinish);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  // Pick up a run that was already going when the page loaded.
  useEffect(() => {
    let cancelled = false;
    api<AiTagStatus>('/sync/ai/status').then(
      (s) => {
        if (!cancelled && isRunning(s)) setWatching(true);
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
      api<AiTagStatus>('/sync/ai/status').then(
        (s) => {
          if (cancelled) return;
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
    // The first poll is immediate: right after a sync the job may still be "waiting".
    timer = setTimeout(poll, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [watching]);

  const watch = useCallback(() => {
    setWatching(true);
  }, []);

  return { running: watching, watch };
}
