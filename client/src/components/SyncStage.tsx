import { AnimatePresence, motion } from 'motion/react';
import { memo, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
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
 * A small popup pinned to the bottom right of the screen, so it never shifts the layout. It fades in when a sync
 * starts, shows real progress and a rotating joke, then closes itself after the result.
 * Syncing is a background job: nothing here ever blocks the page.
 */
export const SyncStage = memo(function SyncStage({
  running,
  progress,
  outcome,
  stats,
  onRetry,
}: Props) {
  const reduced = useReducedMotion();
  const open = running || outcome !== null;
  const fade = reduced ? 0 : DURATION.base;

  // Portalled to the body: a transformed ancestor would otherwise pin it somewhere else.
  return createPortal(
    <AnimatePresence initial={false}>
      {open && (
        <motion.section
          key="stage"
          aria-label="sync"
          initial={{ opacity: 0, y: reduced ? 0 : 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: reduced ? 0 : 12 }}
          transition={{ duration: reduced ? 0 : DURATION.base, ease: EASE_OUT }}
          className="border-hairline bg-popover fixed right-4 bottom-4 z-50 w-[calc(100vw-2rem)] max-w-md rounded-2xl border p-6 sm:right-6 sm:bottom-6"
        >
          <div className="flex items-start gap-5">
            <SyncMark settled={outcome !== null} />
            <div className="min-w-0 flex-1 space-y-4">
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
                  {outcome === null && <QuipLine stats={stats} fade={fade} />}
                </>
              )}
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>,
    document.body,
  );
});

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
    <div className="relative h-10" aria-hidden="true">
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
      <p className="text-sm">the sync stopped before it finished. press retry to run it again.</p>
      <p className="text-muted-foreground font-mono text-xs">{error}</p>
      <Button size="sm" variant="outline" onClick={onRetry}>
        retry
      </Button>
    </div>
  );
}
