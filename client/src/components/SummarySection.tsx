import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useId, useState, type ReactNode } from 'react';
import { bankFor } from '@/lib/banks';
import { formatAmount } from '@/lib/format';
import { DURATION, EASE_OUT, SPRING } from '@/lib/motion';
import type { AccountRef, Summary, SummaryGroup } from '@/lib/types';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { cn } from '@/lib/utils';
import { AmountCountUp } from './CountUp';
import { Dot } from './Dot';
import { CategoryIcon } from './icons/CategoryIcon';
import { SectionLabel } from './SectionLabel';
import { SummarySkeleton } from './Skeleton';

interface Props {
  /** The selected range in a sentence ("in oct 2026", "on 14 oct"), for empty and error lines. */
  phrase: string;
  summary: Summary | null;
  /** Right side of the section header: the range picker. */
  aside: ReactNode;
  /** The spend heatmap, directly under the spent hero in the left column. */
  heatmap: ReactNode;
  /** The account or card the ledger is scoped to, or null for all of them. */
  account: AccountRef | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  /** The Untagged row: turn on "only untagged" and go to the transactions. */
  onShowUntagged: () => void;
  /** The group the transactions are filtered to, or null. */
  activeGroupId: string | null;
  /** A group's title: filter the transactions to it (again to clear) and go to them. */
  onFilterGroup: (groupId: string) => void;
}

const ROW = 'grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_auto] items-center gap-4';

/** Bar lengths are a visual ratio only (0 to 1), so converting to Number here is fine. */
function share(amount: string, max: string): number {
  const m = Number(max);
  return m > 0 ? Math.min(1, Math.max(0.005, Number(amount) / m)) : 0;
}

export function SummarySection({
  phrase,
  summary,
  aside,
  heatmap,
  account,
  loading,
  error,
  onRetry,
  onShowUntagged,
  activeGroupId,
  onFilterGroup,
}: Props) {
  const [movementOpen, setMovementOpen] = useState(false);
  const reduced = useReducedMotion();
  const untagged = summary?.untagged;
  const hasMovement = summary !== null && summary.movement.length > 0;

  return (
    <section aria-labelledby="summary-heading" className="space-y-8">
      <SectionLabel index="02" id="summary-heading" aside={aside}>
        summary
      </SectionLabel>

      {error ? (
        <InlineError message={`the summary ${phrase} did not load: ${error}`} onRetry={onRetry} />
      ) : !summary ? (
        <SummarySkeleton below={heatmap} />
      ) : (
        <div
          className={cn(
            'grid gap-10 transition-opacity duration-200 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-16',
            loading && 'opacity-60',
          )}
        >
          {/* Left column: the hero, then the heatmap. Anything added later stacks under it. */}
          <div className="flex min-w-0 flex-col gap-10">
            <div>
              {/* The range is in the picker right above; only the scope is added here. */}
              <p className="label-mono normal-case">
                spent
                {account && ` · ${bankFor(account.bank).shortName} ••${account.last4}`}
              </p>
              <p className="type-display mt-3 text-[clamp(3.5rem,13vw,8rem)] md:text-[clamp(3rem,5.6vw,6.5rem)]">
                <span className="text-currency">₹</span>
                <AmountCountUp amount={summary.total} />
              </p>
              {hasMovement && (
                <button
                  type="button"
                  aria-expanded={movementOpen}
                  onClick={() => {
                    setMovementOpen((o) => !o);
                  }}
                  className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 mt-4 flex items-center gap-1.5 rounded-sm font-mono text-xs transition-colors outline-none focus-visible:ring-[3px]"
                >
                  ₹{formatAmount(summary.movedTotal)} moved: transfers, savings, investments
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      'size-3.5 transition-transform duration-200',
                      movementOpen && 'rotate-180',
                    )}
                  />
                </button>
              )}
            </div>
            {heatmap}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${summary.from}/${summary.to}`}
              className="self-start"
              initial={{ opacity: 0, y: reduced ? 0 : 6 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: { duration: DURATION.base, ease: EASE_OUT },
              }}
              exit={{ opacity: 0, y: reduced ? 0 : -6, transition: { duration: DURATION.fast } }}
            >
              {summary.spend.length === 0 && (untagged?.count ?? 0) === 0 && !hasMovement ? (
                <p className="text-muted-foreground text-sm">
                  no debits {phrase}. pick another range, or rescan a month from the sync menu.
                </p>
              ) : (
                <>
                  <ul>
                    {summary.spend.map((g) => (
                      <GroupRow
                        key={g.categoryId}
                        group={g}
                        largest={summary.spend[0]?.total ?? '0'}
                        active={activeGroupId === g.categoryId}
                        onFilter={onFilterGroup}
                      />
                    ))}
                    {untagged && untagged.count > 0 && (
                      <li className="border-hairline border-b last:border-b-0">
                        <button
                          type="button"
                          onClick={onShowUntagged}
                          aria-label={`Untagged, ₹${formatAmount(untagged.total)}. show only payments without a category`}
                          className={cn(
                            ROW,
                            'group focus-visible:ring-ring/50 w-full rounded-sm py-2.5 text-left outline-none focus-visible:ring-[3px]',
                          )}
                        >
                          {/* Unassigned, not an alert: muted ink, a dashed bar, no accent. */}
                          <span className="text-muted-foreground flex min-w-0 items-center gap-2 text-sm">
                            <span className="grid size-[18px] shrink-0 place-items-center">
                              <span
                                aria-hidden="true"
                                className="border-neutral-dot size-2.5 rounded-full border border-dashed"
                              />
                            </span>
                            <span className="truncate decoration-1 underline-offset-4 group-hover:underline">
                              Untagged
                            </span>
                          </span>
                          <DashedBar
                            ratio={share(untagged.total, summary.spend[0]?.total ?? untagged.total)}
                          />
                          <span className="text-muted-foreground">
                            <Amount value={untagged.total} />
                          </span>
                        </button>
                      </li>
                    )}
                  </ul>

                  <AnimatePresence initial={false}>
                    {hasMovement && movementOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ height: SPRING, opacity: { duration: DURATION.base } }}
                        className="overflow-hidden"
                      >
                        <p className="label-mono mt-6 pb-1">moved, not spent</p>
                        <ul className="text-muted-foreground">
                          {summary.movement.map((g) => (
                            <GroupRow
                              key={g.categoryId}
                              group={g}
                              largest={summary.movement[0]?.total ?? '0'}
                              active={activeGroupId === g.categoryId}
                              onFilter={onFilterGroup}
                              muted
                            />
                          ))}
                        </ul>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}

function Bar({ ratio, tone }: { ratio: number; tone: 'ink' | 'muted' }) {
  return (
    <span className="bg-hairline h-px" aria-hidden="true">
      <motion.span
        className={cn(
          'block h-px origin-left',
          tone === 'muted' ? 'bg-neutral-dot' : 'bg-foreground',
        )}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: ratio }}
        transition={SPRING}
      />
    </span>
  );
}

/**
 * The untagged share as a dashed hairline (unassigned money). It is revealed with a clip, not
 * scaleX, so the dashes keep their length.
 */
function DashedBar({ ratio }: { ratio: number }) {
  return (
    <span className="h-px" aria-hidden="true">
      <motion.span
        className="border-neutral-dot block border-t border-dashed"
        initial={{ clipPath: 'inset(0 100% 0 0)' }}
        animate={{ clipPath: `inset(0 ${((1 - ratio) * 100).toFixed(2)}% 0 0)` }}
        transition={SPRING}
      />
    </span>
  );
}

function Amount({ value }: { value: string }) {
  return <span className="text-right font-mono text-xs tabular-nums">{formatAmount(value)}</span>;
}

/**
 * One group: icon, name, bar, amount. The title filters the transactions to the group; the rest
 * of the row (bar and amount) opens the subcategories.
 */
function GroupRow({
  group,
  largest,
  active,
  onFilter,
  muted = false,
}: {
  group: SummaryGroup;
  largest: string;
  active: boolean;
  onFilter: (groupId: string) => void;
  muted?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const tone = muted ? 'muted' : 'ink';

  return (
    <li className="border-hairline border-b last:border-b-0">
      <div className={cn(ROW, 'py-2.5')}>
        <button
          type="button"
          aria-pressed={active}
          aria-label={`${active ? 'show all payments' : 'show only'} ${group.name}`}
          onClick={() => {
            onFilter(group.categoryId);
          }}
          className={cn(
            'focus-visible:ring-ring/50 group flex min-w-0 items-center gap-2 rounded-sm text-left text-sm outline-none focus-visible:ring-[3px]',
            active && 'text-brand',
          )}
        >
          <CategoryIcon icon={group.icon} size={18} />
          <span className="truncate decoration-1 underline-offset-4 group-hover:underline">
            {group.name}
          </span>
        </button>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`${group.name} subcategories`}
          onClick={() => {
            setOpen((o) => !o);
          }}
          className="focus-visible:ring-ring/50 col-span-2 grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-sm py-1 text-left outline-none focus-visible:ring-[3px]"
        >
          <Bar ratio={share(group.total, largest)} tone={tone} />
          <Amount value={group.total} />
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.ul
            id={panelId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ height: SPRING, opacity: { duration: DURATION.base, ease: EASE_OUT } }}
            className="overflow-hidden pb-2"
          >
            {group.children.map((c) => (
              <li key={c.categoryId} className={cn(ROW, 'py-1')}>
                <span className="text-muted-foreground flex min-w-0 items-center gap-2 pl-6 font-mono text-xs">
                  <CategoryIcon icon={c.icon} size={14} />
                  <span className="truncate">{c.name}</span>
                </span>
                <Bar ratio={share(c.total, group.total)} tone="muted" />
                <Amount value={c.total} />
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </li>
  );
}

export function InlineError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 py-6" role="alert">
      <p className="flex items-center gap-2 text-sm">
        <Dot tone="danger" /> {message}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="focus-visible:ring-ring/50 rounded-sm font-mono text-xs underline underline-offset-4 outline-none focus-visible:ring-[3px]"
      >
        try again
      </button>
    </div>
  );
}
