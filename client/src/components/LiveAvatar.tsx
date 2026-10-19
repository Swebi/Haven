import { Blobatar } from '@blobatar/react';
import { useAnimate, useSpring, motion, type AnimationPlaybackControls } from 'motion/react';
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { useGaze } from '@blobatar/react/gaze';
import 'blobatar/motion.css';
import 'blobatar/gaze.css';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { EXPRESSIONS, LIFE, TRAITS, swatchFor, type AvatarExpression } from './avatarConfig';

// The navbar avatar. Settings (LIFE) live in avatarConfig.ts.

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

function subscribeVisibility(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange);
  return () => {
    document.removeEventListener('visibilitychange', onChange);
  };
}
function useTabHidden() {
  return useSyncExternalStore(
    subscribeVisibility,
    () => document.hidden,
    () => false,
  );
}

type Moment = 'hop' | 'wobble' | 'shimmy';

interface LiveProps {
  email: string;
  size: number;
  expression: AvatarExpression;
  className?: string;
  syncing: boolean;
  celebrating: boolean;
  failed: boolean;
}

/**
 * The navbar avatar's full life layer: idle motion, blinks, lean, hover, click hop,
 * personality moments and sync reactions. Reduced motion keeps only the eye tracking.
 */
export function LiveAvatar({
  email,
  size,
  expression,
  className,
  syncing,
  celebrating,
  failed,
}: LiveProps) {
  const reduced = useReducedMotion();
  const hidden = useTabHidden();
  const seed = email.trim() || 'haven';
  const swatch = swatchFor(seed);
  const label = email.trim() ? `Avatar for ${email.trim()}` : 'Haven avatar';
  const { ref: gazeRef, lookAt } = useGaze({
    travel: LIFE.eyes.travel,
    settle: LIFE.eyes.settleMs,
    lookAt: 'pointer',
  });

  const boxRef = useRef<HTMLSpanElement>(null);
  const [actionScope, animate] = useAnimate<HTMLSpanElement>();
  const [hover, setHover] = useState(false);
  const [happyEyes, setHappyEyes] = useState(false);
  const [wobblePhase] = useState(() => `-${String(Math.round(rand(0, LIFE.idle.wobbleMs)))}ms`);
  const leanX = useSpring(0, LIFE.lean);
  const leanY = useSpring(0, LIFE.lean);
  const leanR = useSpring(0, LIFE.lean);
  const busy = useRef(false); // a one-shot or the sync loop owns the action layer
  const lastMoment = useRef<Moment | null>(null);
  const happyTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const active = !reduced && !hidden;

  const eyes = () => boxRef.current?.querySelector<SVGGElement>('.mo-eyes') ?? null;
  const center = () => {
    const r = boxRef.current?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: 0, y: 0 };
  };
  const flashHappy = () => {
    clearTimeout(happyTimer.current);
    setHappyEyes(true);
    happyTimer.current = setTimeout(() => {
      setHappyEyes(false);
    }, LIFE.hop.happyEyesMs);
  };
  useEffect(
    () => () => {
      clearTimeout(happyTimer.current);
    },
    [],
  );

  /** Runs a one-shot on the action layer unless the sync loop holds it. */
  const oneShot = async (run: () => AnimationPlaybackControls, force = false) => {
    const el = actionScope.current as HTMLSpanElement | null;
    if (!el || (busy.current && !force)) return;
    busy.current = true;
    try {
      await run().finished;
    } finally {
      busy.current = false;
    }
  };

  const hop = (force = false) => {
    const { heightPx, upStretch, landSquash, durationMs } = LIFE.hop;
    return oneShot(
      () =>
        animate(
          actionScope.current,
          {
            y: [0, -heightPx, 0, 0, 0],
            scaleX: [1, upStretch[0], landSquash[0], 0.98, 1],
            scaleY: [1, upStretch[1], landSquash[1], 1.02, 1],
          },
          { duration: durationMs / 1000, times: [0, 0.4, 0.62, 0.82, 1], ease: 'easeOut' },
        ),
      force,
    );
  };

  // Blinks at random intervals; one in five is a double.
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout>;
    const { minGapMs, maxGapMs, durationMs, closedScaleY, doubleChance, doubleGapMs } = LIFE.blink;
    const once = (delay: number) =>
      eyes()?.animate(
        [{ scale: '1 1' }, { scale: `1 ${String(closedScaleY)}` }, { scale: '1 1' }],
        {
          duration: durationMs,
          delay,
          easing: 'ease-in-out',
          composite: 'add',
        },
      );
    const schedule = () => {
      timer = setTimeout(
        () => {
          once(0);
          if (Math.random() < doubleChance) once(durationMs + doubleGapMs);
          schedule();
        },
        rand(minGapMs, maxGapMs),
      );
    };
    schedule();
    return () => {
      clearTimeout(timer);
    };
  }, [active]);

  // Body lean toward the pointer, and the idle glance when the pointer rests.
  useEffect(() => {
    if (!active) {
      leanX.set(0);
      leanY.set(0);
      leanR.set(0);
      return;
    }
    let idleTimer: ReturnType<typeof setTimeout>;
    let stepTimer: ReturnType<typeof setTimeout>;
    let glancing = false;
    const glance = () => {
      if (syncing) return;
      glancing = true;
      const c = center();
      const reach = LIFE.eyes.glanceReachPx;
      const path = [
        { x: c.x - reach, y: c.y },
        { x: c.x + reach, y: c.y },
        { x: c.x, y: c.y - reach },
        'rest' as const,
      ];
      const step = (i: number) => {
        const target = path[i];
        if (target === undefined) return;
        lookAt(target);
        stepTimer = setTimeout(() => {
          step(i + 1);
        }, LIFE.eyes.glanceStepMs);
      };
      step(0);
    };
    const onMove = (e: PointerEvent) => {
      const c = center();
      const { maxPx, maxDeg, reachPx } = LIFE.lean;
      const nx = clamp1((e.clientX - c.x) / reachPx);
      const ny = clamp1((e.clientY - c.y) / reachPx);
      leanX.set(nx * maxPx);
      leanY.set(ny * maxPx * 0.5);
      leanR.set(nx * maxDeg);
      if (glancing) {
        glancing = false;
        clearTimeout(stepTimer);
        if (!syncing) lookAt('pointer');
      }
      clearTimeout(idleTimer);
      idleTimer = setTimeout(glance, LIFE.eyes.glanceAfterMs);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    idleTimer = setTimeout(glance, LIFE.eyes.glanceAfterMs);
    return () => {
      window.removeEventListener('pointermove', onMove);
      clearTimeout(idleTimer);
      clearTimeout(stepTimer);
      if (glancing && !syncing) lookAt('pointer');
    };
  }, [active, syncing, lookAt, leanX, leanY, leanR]);

  // A small personality moment every 8 to 15 seconds, never the same twice in a row.
  useEffect(() => {
    if (!active || syncing) return;
    let timer: ReturnType<typeof setTimeout>;
    const { minGapMs, maxGapMs, wobbleDeg, wobbleMs, shimmyPx, shimmyMs } = LIFE.personality;
    const schedule = () => {
      timer = setTimeout(
        () => {
          const options = (['hop', 'wobble', 'shimmy'] as const).filter(
            (m) => m !== lastMoment.current,
          );
          const pick = options[Math.floor(Math.random() * options.length)] ?? 'wobble';
          lastMoment.current = pick;
          const el = actionScope.current;
          if (pick === 'hop') void hop();
          else if (pick === 'wobble')
            void oneShot(() =>
              animate(
                el,
                { rotate: [0, -wobbleDeg, wobbleDeg, -wobbleDeg, wobbleDeg * 0.6, 0] },
                { duration: wobbleMs / 1000, ease: 'easeInOut' },
              ),
            );
          else
            void oneShot(() =>
              animate(
                el,
                {
                  x: [0, -shimmyPx, shimmyPx, -shimmyPx, shimmyPx, 0],
                  rotate: [0, -2, 2, -2, 2, 0],
                  scaleY: [1, 0.97, 1.02, 0.97, 1.01, 1],
                },
                { duration: shimmyMs / 1000, ease: 'easeInOut' },
              ),
            );
          schedule();
        },
        rand(minGapMs, maxGapMs),
      );
    };
    schedule();
    return () => {
      clearTimeout(timer);
    };
    // hop/oneShot only read refs and stable setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, syncing]);

  // While syncing: an excited bounce loop and darting eyes.
  useEffect(() => {
    if (!active || !syncing) return;
    const { bounceMs, bouncePx, dartMs, dartReachPx } = LIFE.sync;
    busy.current = true;
    const el = actionScope.current;
    const loop = animate(
      actionScope.current,
      { y: [0, -bouncePx, 0], scaleX: [1, 0.97, 1.04, 1], scaleY: [1, 1.03, 0.96, 1] },
      { duration: bounceMs / 1000, repeat: Infinity, ease: 'easeInOut' },
    );
    const dart = setInterval(() => {
      const c = center();
      lookAt({ x: c.x + rand(-1, 1) * dartReachPx, y: c.y + rand(-1, 0.6) * dartReachPx });
    }, dartMs);
    return () => {
      loop.stop();
      clearInterval(dart);
      busy.current = false;
      lookAt('pointer');
      void animate(
        el,
        { y: 0, scaleX: 1, scaleY: 1 },
        { type: 'spring', stiffness: 380, damping: 32 },
      );
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, syncing, lookAt]);

  // Sync result: one happy hop on success, a short droop then recovery on failure.
  useEffect(() => {
    if (!active || !celebrating) return;
    void hop(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, celebrating]);
  useEffect(() => {
    if (!active || !failed) return;
    const { droopPx, droopDeg, droopScaleY, droopHoldMs, recoverMs } = LIFE.sync;
    const total = 240 + droopHoldMs + recoverMs;
    const t1 = 240 / total;
    const t2 = (240 + droopHoldMs) / total;
    void oneShot(
      () =>
        animate(
          actionScope.current,
          {
            y: [0, droopPx, droopPx, 0],
            rotate: [0, droopDeg, droopDeg, 0],
            scaleY: [1, droopScaleY, droopScaleY, 1],
          },
          { duration: total / 1000, times: [0, t1, t2, 1], ease: 'easeInOut' },
        ),
      true,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, failed]);

  const onEnter = () => {
    setHover(true);
    if (!active) return;
    const { scaleX, scaleY, overshoot, durationMs } = LIFE.hover;
    void oneShot(() =>
      animate(
        actionScope.current,
        { scaleX: [1, scaleX, overshoot, 1], scaleY: [1, scaleY, 2 - overshoot, 1] },
        { duration: durationMs / 1000, times: [0, 0.3, 0.65, 1], ease: 'easeOut' },
      ),
    );
  };
  const onClick = () => {
    if (!active) return;
    flashHappy();
    void hop(true);
  };

  const shown: AvatarExpression = happyEyes ? 'happy' : expression;
  const svg = (
    <Blobatar
      name={seed}
      size={size}
      title={label}
      palette={{ head: swatch.body, eye: swatch.eyes }}
      traits={TRAITS}
      expression={EXPRESSIONS[shown]}
      animate="hover"
      ref={gazeRef}
      className={className}
    />
  );

  const vars = {
    '--blob-breathe-ms': `${String(LIFE.idle.breatheMs)}ms`,
    '--blob-breathe-scale': String(LIFE.idle.breatheScale),
    '--blob-float-ms': `${String(LIFE.idle.floatMs)}ms`,
    '--blob-float-px': `${String(LIFE.idle.floatPx)}px`,
    '--blob-wobble-ms': `${String(LIFE.idle.wobbleMs)}ms`,
    '--blob-wobble-deg': `${String(LIFE.idle.wobbleDeg)}deg`,
    '--blob-wobble-skew': `${String(LIFE.idle.wobbleSkewDeg)}deg`,
    '--blob-wobble-phase': wobblePhase,
    '--blob-eye-widen': String(LIFE.eyes.hoverWiden),
  } as CSSProperties;

  return (
    <span
      ref={boxRef}
      className="blob-live"
      style={vars}
      data-hover={hover && !reduced ? '' : undefined}
      data-paused={hidden ? '' : undefined}
      onPointerEnter={onEnter}
      onPointerLeave={() => {
        setHover(false);
      }}
      onClick={onClick}
    >
      {reduced ? (
        svg
      ) : (
        <motion.span className="blob-layer" style={{ x: leanX, y: leanY, rotate: leanR }}>
          <span ref={actionScope} className="blob-layer">
            <span className="blob-layer blob-float">
              <span className="blob-layer blob-wobble">
                <span className="blob-layer blob-breathe">{svg}</span>
              </span>
            </span>
          </span>
        </motion.span>
      )}
    </span>
  );
}
