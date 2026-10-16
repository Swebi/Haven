import { ChevronDown, RefreshCw } from 'lucide-react';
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
import type { SyncStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

interface Props {
  status: SyncStatus | null;
  running: boolean;
  disabled: boolean;
  onSync: (month: string | null) => void;
}

/**
 * Split pill: the main half syncs new emails since the last run; the chevron opens a
 * menu to rescan one specific month.
 */
export function SyncButton({ status, running, disabled, onSync }: Props) {
  const label = running
    ? status?.state === 'active'
      ? `syncing ${status.month ? formatMonthShort(status.month) + ' ' : ''}${status.progress}%`
      : 'queued…'
    : 'sync';

  return (
    <div
      className="border-hairline inline-flex items-center rounded-full border"
      role="group"
      aria-label="Sync"
    >
      <Button
        variant="ghost"
        size="sm"
        className="rounded-r-none pr-2.5"
        disabled={disabled || running}
        onClick={() => {
          onSync(null);
        }}
        title="Import new alert emails since the last sync"
      >
        <RefreshCw strokeWidth={1.5} className={cn(running && 'animate-spin')} />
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
            aria-label="Sync a specific month"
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
