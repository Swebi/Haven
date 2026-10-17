import { Info } from 'lucide-react';
import { motion } from 'motion/react';
import type { HTMLAttributes, ReactNode } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { bankFor, maskLast4 } from '@/lib/banks';
import { DURATION, EASE_OUT } from '@/lib/motion';
import type { Account } from '@/lib/types';
import { cn } from '@/lib/utils';
import { AccountFacts, RenameControl } from './AccountDetails';
import { BankMark } from './BankMark';
import { HavenMark } from './HavenMark';
import { SelectionRing } from './SelectionRing';

/** role="radio", aria-checked, the roving tabIndex and the click, from AccountsBlock. */
export type RadioProps = HTMLAttributes<HTMLDivElement> & { 'data-radio-key': string };

/** Strip corner radius (rounded-lg) plus the ring's 3px offset. */
const RING_RADIUS = '11';

/**
 * A bank account as a slim row on the page surface: the logo chip, the bank in the display
 * type, "bank account" in mono, the masked number. Bank accounts have no physical card, so no
 * card face, chip or line art. No counts on the front: the details button opens a popover with
 * the first and last payment, the count and rename.
 */
export function AccountStrip({
  account: a,
  selected,
  radio,
  index,
  onRename,
}: {
  account: Account;
  selected: boolean;
  radio: RadioProps;
  /** Position in the list, for the first-load stagger. */
  index: number;
  onRename: (id: string, nickname: string | null) => Promise<void>;
}) {
  const bank = bankFor(a.bank);
  const name = a.nickname ?? bank.name.toLowerCase();
  const details = (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Details for ${bank.name} bank account ending ${a.last4}`}
          className="text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:ring-ring/50 data-[state=open]:text-foreground absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-full opacity-0 transition-opacity duration-[var(--dur-fast)] outline-none group-hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-[3px] data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100"
        >
          <Info className="size-3.5" strokeWidth={1.5} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-64 space-y-3 font-mono text-xs"
        // Esc in the rename input cancels the edit; only the next Esc closes the popover.
        onEscapeKeyDown={(e) => {
          if (e.target instanceof HTMLInputElement) e.preventDefault();
        }}
      >
        <p className="font-display text-sm font-medium">
          {bank.name}
          <span className="text-muted-foreground font-mono text-[11px] font-normal">
            {' '}
            · bank account
          </span>
        </p>
        <AccountFacts account={a} tone="page" />
        <RenameControl account={a} onRename={onRename} tone="page" />
      </PopoverContent>
    </Popover>
  );

  return (
    <StripShell selected={selected} radio={radio} index={index} aside={details}>
      <BankMark bank={a.bank} />
      <span className="min-w-0 flex-1">
        <span className="font-display block truncate text-sm leading-tight font-medium">
          {name}
        </span>
        <span className="text-muted-foreground block font-mono text-[11px] leading-tight">
          bank account
        </span>
      </span>
      <span className="font-mono text-xs tabular-nums">{maskLast4(a.last4)}</span>
    </StripShell>
  );
}

/** "all accounts": the Haven arches in sage inside a hairline chip. Nothing on the right. */
export function AllAccountsStrip({ selected, radio }: { selected: boolean; radio: RadioProps }) {
  return (
    <StripShell selected={selected} radio={radio} index={0}>
      <span className="border-hairline text-brand grid size-7 shrink-0 place-items-center rounded-[6px] border">
        <HavenMark size={18} />
      </span>
      <span className="font-display text-sm font-medium">all accounts</span>
    </StripShell>
  );
}

/**
 * The row itself (the radio), a warm wash on hover, scale 0.99 on press, the drawn sage ring
 * when selected. Rows stagger in once, when the block first mounts; later renders keep them.
 * `aside` (the details button) sits beside the radio, never inside it.
 */
function StripShell({
  selected,
  radio,
  index,
  aside,
  children,
}: {
  selected: boolean;
  radio: RadioProps;
  index: number;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <motion.div
      className="group relative"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DURATION.base, ease: EASE_OUT, delay: index * 0.04 }}
    >
      <div
        {...radio}
        className={cn(
          'strip-wash border-hairline focus-visible:ring-ring/50 relative flex h-14 w-full cursor-pointer items-center gap-3 rounded-lg border px-3 transition-transform duration-[var(--dur-fast)] outline-none select-none focus-visible:ring-[3px] active:scale-[0.99] md:h-16',
          aside && 'pr-11',
        )}
      >
        {children}
      </div>
      <SelectionRing show={selected} radius={RING_RADIUS} />
      {aside}
    </motion.div>
  );
}
