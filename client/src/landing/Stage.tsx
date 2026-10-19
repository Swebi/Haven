import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Avatar, type AvatarExpression } from '@/components/Avatar';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { SCENE } from '@/lib/motion';
import { ArchArt } from './ArchArt';
import { COPY } from './copy';
import { DEMO_CATEGORIES, DEMO_ROWS, type DemoCategory } from './demoData';
import { DemoRows, type Ghost, type Tag } from './DemoRows';
import { useActive, useParallax, useSize } from './hooks';
import { RotatingLine } from './RotatingLine';
import { scene } from './scene';

// The card face (and motion/react with it) is desktop-only garnish: its own chunk, fetched
// once the stage knows it has room for it.
const loadCard = () => import('./LandingCard');
const LandingCard = lazy(loadCard);

/** The demo's feedback: the avatar smiles this long, the line says so this long. */
const HAPPY_MS = 2000;
const LINE_MS = 3000;
/** Tags spread to the vendor's other rows one after another; reset runs back quicker. */
const RIPPLE_MS = 160;
const UNRIPPLE_MS = 90;
/** Auto-play, for visitors who don't touch anything: once per visit, after the entrance. */
const AUTOPLAY = { waitMs: 4000, openMs: 800, pickMs: 520, holdMs: 6000 } as const;
/** The card needs this much stage height; below it the card is the first thing to go. */
const CARD_MIN_STAGE_PX = 620;
/** The scan-to-parsed intro ends when the last row has swapped. */
const INTRO_END =
  SCENE.rows.at +
  (DEMO_ROWS.length - 1) * SCENE.rows.stagger +
  SCENE.rows.scanAt +
  SCENE.rows.scanMs +
  SCENE.rows.swapMs;

type AutoStep = 'wait' | 'open' | 'pick' | 'hold' | 'done';
/** Auto-play happens at most once per page load, and never again once the visitor acts. */
let autoplaySpent = false;

/**
 * The stage: the Haven arch as a frame (ArchArt), and inside it the avatar, three demo
 * payments, the hint and the rotating line. Tagging one payment tags the vendor's others,
 * like the app. Nothing here talks to the API.
 */
export function Stage({ play, elapsed }: { play: boolean; elapsed: number }) {
  const reduced = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const archRef = useRef<HTMLDivElement>(null);
  const active = useActive(stageRef);
  const finePointer = useMediaQuery('(hover: hover) and (pointer: fine)');
  const desktop = useMediaQuery('(min-width: 1024px)');
  useParallax(stageRef, finePointer && !reduced && active);
  const arch = useSize(archRef);
  const stage = useSize(stageRef);
  const showCard = desktop && stage.h >= CARD_MIN_STAGE_PX;

  // ---- demo state -------------------------------------------------------------------------
  const [tags, setTags] = useState<Record<string, Tag | undefined>>({});
  const tagsNow = useRef(tags);
  const [washes, setWashes] = useState<Record<string, number>>({});
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [thinking, setThinking] = useState(play);
  const [happy, setHappy] = useState(false);
  const [lineOverride, setLineOverride] = useState<string | null>(null);
  const ripples = useRef(new Set<ReturnType<typeof setTimeout>>());
  const feedback = useRef<{
    happy?: ReturnType<typeof setTimeout>;
    line?: ReturnType<typeof setTimeout>;
  }>({});

  const updateTags = useCallback(
    (next: (all: Record<string, Tag | undefined>) => Record<string, Tag | undefined>) => {
      tagsNow.current = next(tagsNow.current);
      setTags(tagsNow.current);
    },
    [],
  );
  const washRow = useCallback((id: string) => {
    setWashes((w) => ({ ...w, [id]: (w[id] ?? 0) + 1 }));
  }, []);
  const ripple = useCallback((ms: number, run: () => void) => {
    const id = setTimeout(() => {
      ripples.current.delete(id);
      run();
    }, ms);
    ripples.current.add(id);
  }, []);
  const clearRipples = useCallback(() => {
    for (const id of ripples.current) clearTimeout(id);
    ripples.current.clear();
  }, []);

  useEffect(() => {
    const pending = ripples.current;
    const fb = feedback.current;
    return () => {
      for (const id of pending) clearTimeout(id);
      clearTimeout(fb.happy);
      clearTimeout(fb.line);
    };
  }, []);

  // The avatar thinks while the intro scans the alert emails.
  useEffect(() => {
    if (!play) return;
    const id = setTimeout(
      () => {
        setThinking(false);
      },
      Math.max(0, INTRO_END - elapsed),
    );
    return () => {
      clearTimeout(id);
    };
  }, [play, elapsed]);

  /** The app's rule: this row is the visitor's, the vendor's other rows follow unless hand-tagged. */
  const tag = useCallback(
    (rowId: string, category: DemoCategory, by: 'visitor' | 'autoplay') => {
      const row = DEMO_ROWS.find((r) => r.id === rowId);
      if (!row) return;
      clearRipples();
      const others = DEMO_ROWS.filter(
        (r) => r.vendor === row.vendor && r.id !== rowId && tagsNow.current[r.id]?.source !== 'you',
      );
      updateTags((all) => ({ ...all, [rowId]: { category, source: 'you' } }));
      washRow(rowId);
      others.forEach((r, i) => {
        const apply = () => {
          updateTags((all) => ({ ...all, [r.id]: { category, source: 'auto' } }));
          washRow(r.id);
        };
        if (reduced) apply();
        else ripple((i + 1) * RIPPLE_MS, apply);
      });

      // The avatar smiles; when the tag spread, the line says so for a moment.
      setHappy(true);
      clearTimeout(feedback.current.happy);
      feedback.current.happy = setTimeout(() => {
        setHappy(false);
      }, HAPPY_MS);
      if (others.length > 0) {
        setLineOverride(COPY.taggedEverywhere);
        clearTimeout(feedback.current.line);
        feedback.current.line = setTimeout(() => {
          setLineOverride(null);
        }, LINE_MS);
      }

      if (by === 'visitor') {
        const n = others.length;
        const message = `${row.vendor} tagged as ${category.name}${
          n > 0 ? `, ${String(n)} other payment${n === 1 ? '' : 's'} tagged automatically` : ''
        }`;
        // Cleared first, so the same sentence twice is still announced twice.
        setAnnouncement('');
        ripple(60, () => {
          setAnnouncement(message);
        });
      }
    },
    [clearRipples, reduced, ripple, updateTags, washRow],
  );

  /** Back to untagged, in reverse order (instantly under reduced motion). */
  const reset = useCallback(() => {
    clearRipples();
    const tagged = DEMO_ROWS.filter((r) => tagsNow.current[r.id]).reverse();
    tagged.forEach((r, i) => {
      const apply = () => {
        updateTags((all) => ({ ...all, [r.id]: undefined }));
      };
      if (reduced || i === 0) apply();
      else ripple(i * UNRIPPLE_MS, apply);
    });
  }, [clearRipples, reduced, ripple, updateTags]);

  const allTagged = DEMO_ROWS.every((r) => tags[r.id]);

  // ---- auto-play ---------------------------------------------------------------------------
  const [auto, setAuto] = useState<AutoStep>(() => (autoplaySpent || reduced ? 'done' : 'wait'));
  // Reduced motion never auto-plays (and stops one already under way).
  const autoRunning = auto !== 'done' && !reduced;

  // Any pointer or key cancels it for the rest of the visit, wherever it was.
  useEffect(() => {
    if (!autoRunning) return;
    const cancel = () => {
      autoplaySpent = true;
      setGhost(null);
      setAuto('done');
    };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    for (const e of events) window.addEventListener(e, cancel, { capture: true, passive: true });
    return () => {
      for (const e of events) window.removeEventListener(e, cancel, { capture: true });
    };
  }, [autoRunning]);

  // Each step waits only while the stage is on screen and the tab visible; a pause restarts
  // the step's wait.
  useEffect(() => {
    if (auto === 'done' || reduced || !active) return;
    const first = DEMO_ROWS[0];
    const pick = DEMO_CATEGORIES[0];
    if (!first || !pick) return;
    const steps: Record<Exclude<AutoStep, 'done'>, [number, () => void]> = {
      wait: [
        (play ? Math.max(0, SCENE.done - elapsed) : 0) + AUTOPLAY.waitMs,
        () => {
          autoplaySpent = true;
          setGhost({ rowId: first.id, highlight: null });
          setAuto('open');
        },
      ],
      open: [
        AUTOPLAY.openMs,
        () => {
          setGhost({ rowId: first.id, highlight: pick.id });
          setAuto('pick');
        },
      ],
      pick: [
        AUTOPLAY.pickMs,
        () => {
          setGhost(null);
          tag(first.id, pick, 'autoplay');
          setAuto('hold');
        },
      ],
      hold: [
        AUTOPLAY.holdMs,
        () => {
          reset();
          setAuto('done');
        },
      ],
    };
    const [ms, next] = steps[auto];
    const id = setTimeout(next, ms);
    return () => {
      clearTimeout(id);
    };
  }, [auto, active, reduced, play, elapsed, tag, reset]);

  // Warm the card's chunk as soon as there is room for it.
  useEffect(() => {
    if (showCard) void loadCard();
  }, [showCard]);

  const expression: AvatarExpression = happy ? 'happy' : thinking ? 'thinking' : 'idle';
  const footnote = scene(SCENE.footnote.at, SCENE.footnote.ms);

  return (
    <div ref={stageRef} className="landing-stage" data-paused={active ? undefined : ''}>
      <div ref={archRef} className="landing-arch">
        <ArchArt w={arch.w} h={arch.h} />
        <div className="landing-arch-content">
          <div
            aria-hidden="true"
            className="landing-avatar landing-pop"
            style={scene(SCENE.avatar.at, SCENE.avatar.ms)}
          >
            <Avatar
              email="haven"
              size={110}
              animate="always"
              gaze
              expression={expression}
              className="landing-blob"
            />
          </div>

          <DemoRows
            intro={play}
            reduced={reduced}
            tags={tags}
            washes={washes}
            ghost={autoRunning ? ghost : null}
            onTag={tag}
          />

          <div className="landing-footnote landing-enter" style={footnote}>
            <p className="label-mono">{COPY.demoHint}</p>
            <button
              type="button"
              className="landing-reset label-mono hover:text-foreground focus-visible:ring-ring/50 rounded-full px-2 py-0.5 outline-none focus-visible:ring-[3px]"
              data-shown={allTagged || undefined}
              onClick={() => {
                // The button hides as the rows untag: the first chip takes focus instead.
                stageRef.current?.querySelector<HTMLButtonElement>('.landing-row button')?.focus();
                reset();
              }}
            >
              {COPY.reset}
            </button>
          </div>
          <div className="landing-enter landing-rotating-slot" style={footnote}>
            <RotatingLine override={lineOverride} running={active} />
          </div>
        </div>
      </div>

      {showCard && (
        <Suspense fallback={null}>
          <LandingCard />
        </Suspense>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
