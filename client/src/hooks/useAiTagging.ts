import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { poll } from '@/lib/poll';
import type { AiTagStatus } from '@/lib/types';

const POLL_MS = 3000;
const isRunning = (s: AiTagStatus | null) => s?.state === 'waiting' || s?.state === 'active';

/**
 * The background ai-tagging job that a sync enqueues. Silent: no stage, no jokes. `initial` is
 * the job state the page loaded with (from the dashboard). Call watch() after a sync finishes;
 * it polls /sync/ai/status every 3s while the job runs (paused while the tab is hidden) and
 * calls onFinish once when it ends.
 */
export function useAiTagging(onFinish: (status: AiTagStatus) => void, initial: AiTagStatus | null) {
  const [watching, setWatching] = useState(false);
  const [seenInitial, setSeenInitial] = useState(false);
  const onFinishRef = useRef(onFinish);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  // Pick up a run that was already going when the page loaded.
  if (!seenInitial && initial) {
    setSeenInitial(true);
    if (isRunning(initial)) setWatching(true);
  }

  useEffect(() => {
    if (!watching) return;
    let cancelled = false;
    // The first poll is immediate: right after a sync the job may still be "waiting".
    const stop = poll(
      (next) => {
        api<AiTagStatus>('/sync/ai/status').then(
          (s) => {
            if (cancelled) return;
            if (isRunning(s)) {
              next();
            } else {
              setWatching(false);
              onFinishRef.current(s);
            }
          },
          () => {
            if (!cancelled) next();
          },
        );
      },
      POLL_MS,
      false,
    );
    return () => {
      cancelled = true;
      stop();
    };
  }, [watching]);

  const watch = useCallback(() => {
    setWatching(true);
  }, []);

  return { running: watching, watch };
}
