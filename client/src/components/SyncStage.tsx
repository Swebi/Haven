import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { DURATION, EASE_OUT } from '@/lib/motion';
import { QUIP_INTERVAL_MS, QuipDeck } from '@/lib/quips';
import type { QuipStats, SyncProgress } from '@/lib/types';
import { CountUp } from './CountUp';
import { SyncMark } from './SyncMark';

export type SyncOutcome = { kind: 'done'; stored: number } | { kind: 'failed'; error: string };

interface Props {
  /** A sync job is waiting or running. */
  running: boolean;
  progress: SyncProgress | null;
  /** How the last sync ended, while that result is still on screen. */
  outcome: SyncOutcome | null;
  stats: QuipStats | null;
  onRetry: () => void;
}

/**
 * A non-blocking panel at the top of the content area, under the navbar. It opens with a height animation when a sync
 * starts, shows real progress and a rotating joke, then closes itself after the result.
 * Syncing is a background job: nothing here ever blocks the page.
 */
export function SyncStage({ running, progress, outcome, stats, onRetry }: Props) {
  const reduced = useReducedMotion();
  const open = running || outcome !== null;
  const fade = reduced ? 0 : DURATION.base;

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.section
          key="stage"
          aria-label="Sync"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: reduced ? 0 : DURATION.slow, ease: EASE_OUT }}
          className="overflow-hidden"
        >
          <div className="border-hairline flex flex-col items-center gap-5 border-y px-2 py-8 text-center sm:flex-row sm:gap-8 sm:px-6 sm:text-left">
            <SyncMark settled={outcome !== null} />
            <div className="w-full max-w-xl min-w-0 space-y-4">
              {outcome?.kind === 'failed' ? (
                <FailedBody error={outcome.error} onRetry={onRetry} />
              ) : (
                <>
                  <StatusLine running={running} progress={progress} outcome={outcome} />
                  <div
                    className="indeterminate-bar"
                    data-settled={outcome !== null || undefined}
                    aria-hidden="true"
                  >
                    <span />
                  </div>
                  {outcome === null ? (
                    <QuipLine stats={stats} fade={fade} />
                  ) : (
                    <div className="h-12" aria-hidden="true" />
                  )}
                </>
              )}
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}

function StatusLine({
  running,
  progress,
  outcome,
}: {
  running: boolean;
  progress: SyncProgress | null;
  outcome: SyncOutcome | null;
}) {
  let content: React.ReactNode;
  if (outcome?.kind === 'done') {
    content =
      outcome.stored === 0 ? (
        'nothing new. your wallet had a quiet one.'
      ) : (
        <>
          done. <CountUp value={outcome.stored} /> new{' '}
          {outcome.stored === 1 ? 'payment' : 'payments'}.
        </>
      );
  } else if (!running) {
    content = 'syncing…';
  } else if (progress?.phase === 'reading' && progress.found > 0) {
    content = (
      <>
        reading emails · <CountUp value={progress.processed} /> of{' '}
        <CountUp value={progress.found} />
      </>
    );
  } else if (progress?.phase === 'reading') {
    content = 'checking for new mail…';
  } else {
    content = 'searching your inbox…';
  }
  return (
    <p className="text-foreground font-mono text-xs lowercase" role="status" aria-live="polite">
      {content}
    </p>
  );
}

/** One line of humour at a time, swapped every 2.8 seconds. Decorative, so hidden from screen readers. */
function QuipLine({ stats, fade }: { stats: QuipStats | null; fade: number }) {
  const [deck] = useState(() => new QuipDeck());
  const [line, setLine] = useState(() => deck.next());

  useEffect(() => {
    deck.setStats(stats);
  }, [deck, stats]);

  useEffect(() => {
    const id = setInterval(() => {
      setLine(deck.next());
    }, QUIP_INTERVAL_MS);
    return () => {
      clearInterval(id);
    };
  }, [deck]);

  return (
    <div className="relative h-12" aria-hidden="true">
      <AnimatePresence initial={false}>
        <motion.p
          key={line}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: fade * 1.25, ease: EASE_OUT }}
          className="text-muted-foreground absolute inset-x-0 top-0 text-sm"
        >
          {line}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}

function FailedBody({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="space-y-3" role="alert">
      <p className="text-sm">The sync stopped before it finished. Press retry to run it again.</p>
      <p className="text-muted-foreground font-mono text-xs">{error}</p>
      <Button size="sm" variant="outline" onClick={onRetry}>
        retry
      </Button>
    </div>
  );
}
