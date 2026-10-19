import { Info, Undo2 } from '@/components/icons/lucide';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
} from 'motion/react';
import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { KIND_LABEL, bankFor, maskLast4 } from '@/lib/banks';
import { DURATION, SPRING } from '@/lib/motion';
import type { Account } from '@/lib/types';
import { cn, FOCUS_RING } from '@/lib/utils';
import { AccountFacts, RenameControl } from './AccountDetails';
import type { RadioProps } from './AccountStrip';
import { BankMark } from './BankMark';
import { Contactless, EmbossedMark, EmvChip, LineArt } from './CardArt';
import { SelectionRing } from './SelectionRing';

const BULLETS = String.fromCharCode(0x2022).repeat(4);
/** Smooths the pointer for the parallax layers: soft, so the shift eases rather than snaps. */
const POINTER_SPRING = { stiffness: 120, damping: 26 };
/** Most the line art and the embossed mark move under the pointer, in px. Kept marginal. */
const ART_SHIFT = 1;
const MARK_SHIFT = 2;
const FLIP_SPRING = { type: 'spring', stiffness: 260, damping: 30 } as const;

/**
 * A credit or debit card as a physical card: real proportions (85.6 x 53.98, ratio 1.586), a
 * corner radius of 4.5% of the width (container query units), and the SAME dark surface in
 * both themes. Chip, contactless mark, the number as "•••• •••• •••• 3579" with a 1px emboss,
 * the nickname if any. No network logo (we do not know it), no bank name, no counts.
 *
 * Desktop: on the active card the line art and embossed mark shift at different depths and a
 * faint highlight follows the pointer while hovering. The card itself stays flat (no tilt).
 * Touch and reduced motion: none of that. The details button (or Enter / Space on the
 * focused active card) flips it to the back; the button or Esc flips it back. Reduced motion
 * crossfades instead of flipping.
 */
export function CardFace({
  account: a,
  selected,
  active,
  radio,
  onRename,
  mark,
  showcase = false,
}: {
  account: Account;
  selected: boolean;
  /** The centred card in the carousel. Only it reacts to the pointer, flips and offers details. */
  active: boolean;
  radio: RadioProps;
  onRename: (id: string, nickname: string | null) => Promise<void>;
  /** Drawn in place of the bank's logo (the landing's display card shows the Haven mark). */
  mark?: ReactNode;
  /** A display card (the landing): the front only, no details button, no flip. */
  showcase?: boolean;
}) {
  const reduced = useReducedMotion();
  const finePointer = useMediaQuery('(hover: hover) and (pointer: fine)');
  const pointerFx = finePointer && !reduced && active;
  const [flippedState, setFlipped] = useState(false);
  // A card that slides out of the centre shows its front again.
  const flipped = flippedState && active;
  const [hovering, setHovering] = useState(false);
  const front = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);

  // Pointer position over the card, 0..1 on each axis; 0.5 is the centre (rest).
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const sx = useSpring(px, POINTER_SPRING);
  const sy = useSpring(py, POINTER_SPRING);
  const artX = useTransform(sx, [0, 1], [-ART_SHIFT, ART_SHIFT]);
  const artY = useTransform(sy, [0, 1], [-ART_SHIFT, ART_SHIFT]);
  const markX = useTransform(sx, [0, 1], [-MARK_SHIFT, MARK_SHIFT]);
  const markY = useTransform(sy, [0, 1], [-MARK_SHIFT, MARK_SHIFT]);
  const hx = useTransform(px, (v) => v * 100);
  const hy = useTransform(py, (v) => v * 100);
  // The only highlight allowed anywhere: at most 7% cream, only while hovering.
  const highlight = useMotionTemplate`radial-gradient(circle at ${hx}% ${hy}%, color-mix(in srgb, var(--card-ink) 7%, transparent), transparent 60%)`;

  const credit = a.kind === 'CREDIT_CARD';
  const surface = credit ? 'var(--card-credit)' : 'var(--card-debit)';
  const bank = bankFor(a.bank);

  function rest() {
    px.set(0.5);
    py.set(0.5);
    setHovering(false);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!pointerFx || e.pointerType !== 'mouse') return;
    const box = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - box.left) / box.width);
    py.set((e.clientY - box.top) / box.height);
    if (!hovering) setHovering(true);
  }

  function flip(next: boolean, moveFocus: boolean) {
    setFlipped(next);
    if (!moveFocus) return;
    // After the render that lifts `inert` from the face being shown.
    requestAnimationFrame(() => {
      (next ? back : front).current?.focus({ preventScroll: true });
    });
  }

  function onFrontKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (showcase || !active || (e.key !== 'Enter' && e.key !== ' ')) return;
    // Handled here, so the radiogroup does not also treat Space as a selection.
    e.preventDefault();
    e.stopPropagation();
    flip(true, true);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (flipped && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      flip(false, true);
    }
  }

  const faceBase =
    'absolute inset-0 rounded-[4.5cqw] border border-card-edge text-card-ink [backface-visibility:hidden]';

  return (
    <div
      className="@container relative [perspective:1000px]"
      onPointerMove={onPointerMove}
      onPointerLeave={rest}
      onKeyDown={onKeyDown}
    >
      <motion.div
        className="relative [transform-style:preserve-3d]"
        animate={{ y: selected ? -4 : 0 }}
        transition={SPRING}
      >
        <motion.div
          className="relative aspect-[1.586] [transform-style:preserve-3d]"
          animate={{ rotateY: !reduced && flipped ? 180 : 0 }}
          transition={reduced ? { duration: 0 } : FLIP_SPRING}
        >
          {/* Front */}
          <motion.div
            inert={flipped}
            className={faceBase}
            style={{ backgroundColor: surface }}
            animate={{ opacity: reduced && flipped ? 0 : 1 }}
            transition={{ duration: DURATION.fast }}
          >
            <div className="absolute inset-0 overflow-hidden rounded-[inherit]">
              <Parallax x={artX} y={artY} on={pointerFx}>
                <LineArt
                  seed={a.id}
                  color={credit ? 'var(--card-line-credit)' : 'var(--card-ink)'}
                  opacity={credit ? 0.18 : 0.14}
                />
              </Parallax>
              {credit && (
                <Parallax x={markX} y={markY} on={pointerFx}>
                  <EmbossedMark surface={surface} />
                </Parallax>
              )}
              <motion.div
                aria-hidden="true"
                className="absolute inset-0"
                style={{ backgroundImage: highlight }}
                animate={{ opacity: hovering && pointerFx ? 1 : 0 }}
                transition={{ duration: DURATION.base }}
              />
            </div>

            <div
              {...radio}
              ref={front}
              onKeyDown={onFrontKeyDown}
              // The radio sits inside the face's 1px border, so its outline sits 1px further out.
              className={cn(
                FOCUS_RING,
                'absolute inset-0 cursor-pointer rounded-[inherit] select-none focus-visible:outline-offset-[3px]',
              )}
            >
              {mark ? (
                <span className="absolute top-[5.5cqw] left-[6cqw]">{mark}</span>
              ) : (
                <BankMark bank={a.bank} className="absolute top-[5.5cqw] left-[6cqw]" />
              )}
              <span className="text-card-ink-muted absolute top-[6cqw] right-[6cqw] font-mono text-[max(10px,3.4cqw)] lowercase">
                {credit ? 'credit' : 'debit'}
              </span>
              <span className="absolute top-[27cqw] left-[6cqw] flex items-center gap-[2.5cqw]">
                <EmvChip />
                <Contactless />
              </span>
              <Embossed className="absolute top-[42cqw] left-[6cqw] font-mono text-[5.4cqw] tracking-[0.14em] whitespace-nowrap tabular-nums">
                {BULLETS} {BULLETS} {BULLETS} {a.last4}
              </Embossed>
              {a.nickname && (
                <span className="font-display absolute right-[6cqw] bottom-[5cqw] max-w-[55%] truncate text-[max(11px,3.6cqw)]">
                  {a.nickname}
                </span>
              )}
            </div>
          </motion.div>

          {/* Back: the magnetic stripe, then the details and rename. */}
          {!showcase && (
            <motion.div
              ref={back}
              inert={!flipped}
              tabIndex={-1}
              role="group"
              aria-label={`${bank.name} ${KIND_LABEL[a.kind]} details. escape to flip back.`}
              className={cn(faceBase, FOCUS_RING, !reduced && '[transform:rotateY(180deg)]')}
              style={{ backgroundColor: surface }}
              initial={false}
              animate={{ opacity: reduced && !flipped ? 0 : 1 }}
              transition={{ duration: DURATION.fast }}
            >
              <span
                aria-hidden="true"
                className="bg-card-stripe border-card-ink/10 absolute inset-x-0 top-[6cqw] h-[11cqw] border-y"
              />
              <div className="absolute inset-x-[6cqw] top-[21cqw] bottom-[4.5cqw] flex flex-col justify-between font-mono text-[max(10px,3.1cqw)] leading-snug">
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-x-[4cqw] pr-[8cqw]">
                  <div className="min-w-0">
                    <p className="font-display truncate text-[max(11px,3.5cqw)] font-medium">
                      {bank.name}
                    </p>
                    <p className="text-card-ink-muted">{KIND_LABEL[a.kind]}</p>
                    <p className="tabular-nums">{maskLast4(a.last4)}</p>
                  </div>
                  <AccountFacts account={a} tone="card" />
                </div>
                <div>
                  <RenameControl account={a} onRename={onRename} tone="card" />
                </div>
              </div>
            </motion.div>
          )}
        </motion.div>

        {/* Selection draws over the face's own border (radius 4.5% of the width). After the
            faces in the DOM, so it paints on top of their opaque surface. */}
        <SelectionRing show={selected} radius="4.4%" />

        {active && !showcase && (
          <button
            type="button"
            aria-label={
              flipped ? `back to the ${KIND_LABEL[a.kind]} front` : `${KIND_LABEL[a.kind]} details`
            }
            aria-expanded={flipped}
            onClick={() => {
              flip(!flipped, false);
            }}
            className={cn(
              'text-card-ink-muted hover:text-card-ink hover:bg-card-ink/10 absolute top-[26cqw] right-[4.5cqw] grid size-7 [transform:translateZ(1px)] place-items-center rounded-full',
              FOCUS_RING,
            )}
          >
            {flipped ? (
              <Undo2 className="size-3.5" strokeWidth={1.5} />
            ) : (
              <Info className="size-3.5" strokeWidth={1.5} />
            )}
          </button>
        )}
      </motion.div>
    </div>
  );
}

/** A decorative layer that shifts with the pointer (parallax) while hovering. */
function Parallax({
  x,
  y,
  on,
  children,
}: {
  x: MotionValue<number>;
  y: MotionValue<number>;
  on: boolean;
  children: ReactNode;
}) {
  return (
    <motion.div className="absolute inset-0" style={on ? { x, y } : undefined}>
      {children}
    </motion.div>
  );
}

/**
 * Text pressed into the card: a 1px light copy up-left and a 1px dark copy down-right under
 * the real text. Offset copies, not a shadow.
 */
function Embossed({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className={className}>
      <span aria-hidden="true" className="absolute -top-px -left-px opacity-25">
        {children}
      </span>
      <span aria-hidden="true" className="text-card-stripe absolute top-px left-px opacity-90">
        {children}
      </span>
      <span className="relative">{children}</span>
    </span>
  );
}
