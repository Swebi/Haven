import { memo, useState } from 'react';
import { toast } from 'sonner';
import { Download } from '@/components/icons/lucide';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { errorMessage } from '@/lib/api';
import { downloadFile, exportFileName, fetchAllTransactions, toCsv } from '@/lib/exportSheet';
import type { View } from '@/lib/ledgerStore';
import type { DayRange } from '@/lib/day';
import { plural } from '@/lib/format';

interface Props {
  /** What the transactions table shows now: range, day, filters and sort. */
  view: View & { range: DayRange };
}

/**
 * Next to the range picker: downloads the transactions table, as filtered and sorted on screen,
 * as a CSV that opens in Excel, Numbers or Google Sheets. It reads every page, not just the
 * rows scrolled to.
 */
export const ExportButton = memo(function ExportButton({ view }: Props) {
  const [busy, setBusy] = useState(false);

  async function run() {
    if (busy) return;
    setBusy(true);
    try {
      const rows = await fetchAllTransactions(view);
      if (rows.length === 0) {
        toast('nothing to export', { description: 'no payments match this view.' });
        return;
      }
      downloadFile(exportFileName(view.range, view.day), toCsv(rows), 'text/csv;charset=utf-8');
      toast.success('sheet downloaded', { description: plural(rows.length, 'payment') });
    } catch (err) {
      toast.error('export did not finish', { description: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="export these payments as a spreadsheet"
          aria-busy={busy}
          disabled={busy}
          onClick={() => {
            void run();
          }}
        >
          <Download
            className={busy ? 'text-muted-foreground animate-pulse' : 'text-muted-foreground'}
          />
        </Button>
      </TooltipTrigger>
      <TooltipContent>export as sheet</TooltipContent>
    </Tooltip>
  );
});
