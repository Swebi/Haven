import { Check, ChevronDown, RefreshCw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatMonthShort, recentMonths } from '@/lib/format';
import { DURATION, EASE_OUT } from '@/lib/motion';
import type { SyncStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

interface Props {
  status: SyncStatus | null;
  running: boolean;
  /** The last sync just finished well: the icon shows a check for a moment. */
  succeeded: boolean;
  disabled: boolean;
  /** The rescan for cards is running (it shares the pill with syncs). */
  relinking: boolean;
  onSync: (month: string | null) => void;
  onRelink: () => void;
}

/**
 * Split pill: the main half syncs new emails since the last run; the chevron opens a
 * menu to rescan one specific month.
 */
export function SyncButton({
  status,
  running,
  succeeded,
  disabled,
  relinking,
  onSync,
  onRelink,
}: Props) {
  const label = relinking
    ? 'rescanning…'
    : running
      ? status?.state === 'active'
        ? `syncing${status.month ? ' ' + formatMonthShort(status.month) : ''}`
        : 'queued…'
      : 'sync';

  return (
    <div
      className="border-hairline inline-flex items-center rounded-full border"
      role="group"
      aria-label="sync"
    >
      <Button
        variant="ghost"
        size="sm"
        className="rounded-r-none pr-2.5"
        disabled={disabled || running}
        onClick={() => {
          onSync(null);
        }}
        title="import new alert emails since the last sync"
      >
        <AnimatePresence mode="wait" initial={false}>
          {succeeded && !running ? (
            <motion.span
              key="check"
              className="inline-flex"
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            >
              <Check strokeWidth={1.75} className="text-brand" />
            </motion.span>
          ) : (
            <motion.span
              key="sync"
              className="inline-flex"
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            >
              <RefreshCw strokeWidth={1.5} className={cn(running && 'animate-spin')} />
            </motion.span>
          )}
        </AnimatePresence>
        <span aria-live="polite">{label}</span>
      </Button>
      <span className="bg-hairline h-4 w-px" aria-hidden="true" />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="rounded-l-none"
            disabled={disabled || running}
            aria-label="sync a specific month"
          >
            <ChevronDown strokeWidth={1.5} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-96 min-w-56">
          <DropdownMenuItem
            className="font-mono text-xs"
            onSelect={() => {
              onSync(null);
            }}
          >
            new emails since last sync
          </DropdownMenuItem>
          <DropdownMenuItem className="font-mono text-xs" onSelect={onRelink}>
            rescan old emails for cards
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="label-mono">rescan one month</DropdownMenuLabel>
          {recentMonths(12).map((month) => (
            <DropdownMenuItem
              key={month}
              className="font-mono text-xs"
              onSelect={() => {
                onSync(month);
              }}
            >
              {formatMonthShort(month)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
