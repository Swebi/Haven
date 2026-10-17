import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { DURATION, EASE_OUT } from '@/lib/motion';
import { QUIP_INTERVAL_MS, QuipDeck } from '@/lib/quips';
import type { QuipStats, RelinkProgress, SyncProgress } from '@/lib/types';
import { CountUp } from './CountUp';
import { SyncMark } from './SyncMark';

export type SyncOutcome =
  | { kind: 'done'; stored: number }
  | { kind: 'relinked'; result: RelinkProgress }
  | { kind: 'failed'; error: string };

/** "sync" imports new emails (with jokes); "relink" rescans old ones for cards (counts only). */
export type StageMode = 'sync' | 'relink';

interface Props {
  mode: StageMode;
  /** A sync job is waiting or running. */
  running: boolean;
  progress: SyncProgress | null;
  /** Counts from the relink job, in relink mode. */
  relinkProgress: RelinkProgress | null;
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
export function SyncStage({
  mode,
  running,
  progress,
  relinkProgress,
  outcome,
  stats,
  onRetry,
}: Props) {
  const reduced = useReducedMotion();
  const open = running || outcome !== null;
  const fade = reduced ? 0 : DURATION.base;

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.section
          key="stage"
          aria-label="sync"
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
                <FailedBody mode={mode} error={outcome.error} onRetry={onRetry} />
              ) : mode === 'relink' ? (
                <RelinkBody running={running} progress={relinkProgress} outcome={outcome} />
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

/**
 * The rescan for cards: real counts and nothing else (the jokes belong to normal syncs).
 * Ends with the report: how many were linked and how many emails carry no last 4.
 */
function RelinkBody({
  running,
  progress,
  outcome,
}: {
  running: boolean;
  progress: RelinkProgress | null;
  outcome: SyncOutcome | null;
}) {
  const done = outcome?.kind === 'relinked' ? outcome.result : null;
  const counts = done ?? progress;
  let status: React.ReactNode;
  if (done && done.total === 0) {
    status = 'every payment already has its account or card.';
  } else if (done) {
    status = 'rescan finished.';
  } else if (!running || !counts) {
    status = 'finding payments without an account or card…';
  } else {
    status = (
      <>
        rescanning old emails · <CountUp value={counts.scanned} /> of{' '}
        <CountUp value={counts.total} />
      </>
    );
  }

  return (
    <>
      <p className="text-foreground font-mono text-xs lowercase" role="status" aria-live="polite">
        {status}
      </p>
      <div
        className="indeterminate-bar"
        data-settled={done !== null || undefined}
        aria-hidden="true"
      >
        <span />
      </div>
      <p className="text-muted-foreground min-h-12 font-mono text-xs lowercase tabular-nums">
        {counts && counts.total > 0 && (
          <>
            scanned <CountUp value={counts.scanned} /> · linked <CountUp value={counts.linked} /> ·
            unlinked <CountUp value={counts.unlinked} />
            {done && done.unlinked > 0 && (
              <span className="mt-1 block normal-case">
                {done.unlinked === 1 ? 'that email does' : 'those emails do'} not carry the last 4
                digits of an account or card, so {done.unlinked === 1 ? 'it stays' : 'they stay'}{' '}
                unlinked.
              </span>
            )}
          </>
        )}
      </p>
    </>
  );
}

function FailedBody({
  mode,
  error,
  onRetry,
}: {
  mode: StageMode;
  error: string;
  onRetry: () => void;
}) {
  return (
    <div className="space-y-3" role="alert">
      <p className="text-sm">
        {mode === 'relink' ? 'the rescan' : 'the sync'} stopped before it finished. press retry to
        run it again.
      </p>
      <p className="text-muted-foreground font-mono text-xs">{error}</p>
      <Button size="sm" variant="outline" onClick={onRetry}>
        retry
      </Button>
    </div>
  );
}
