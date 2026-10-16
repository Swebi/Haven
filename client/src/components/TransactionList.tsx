import { useCallback, useRef } from 'react';
import { formatAmount, formatDay } from '@/lib/format';
import type { Transaction } from '@/lib/types';
import { cn } from '@/lib/utils';
import { CategoryCombobox } from './CategoryCombobox';

interface Props {
  transactions: Transaction[];
  categories: string[];
  dimmed: boolean;
  onTag: (transaction: Transaction, category: string) => void;
}

export function TransactionList({ transactions, categories, dimmed, onTag }: Props) {
  const cells = useRef(new Map<string, HTMLButtonElement>());

  const focusRow = useCallback(
    (index: number) => {
      // Clamp so the last row keeps focus instead of dropping it to <body>.
      const target = transactions[Math.min(Math.max(index, 0), transactions.length - 1)];
      if (target) cells.current.get(target.id)?.focus();
    },
    [transactions],
  );

  return (
    <div className={cn('transition-opacity', dimmed && 'opacity-60')}>
      <div
        className="label-mono border-hairline hidden grid-cols-[5rem_minmax(0,1fr)_8rem_minmax(0,14rem)] gap-4 border-b py-2 md:grid"
        aria-hidden="true"
      >
        <span>date</span>
        <span>vendor</span>
        <span className="text-right">amount</span>
        <span className="pl-2.5">category</span>
      </div>
      <ul aria-label="Transactions">
        {transactions.map((t, index) => (
          <li
            key={t.id}
            className={cn(
              'border-hairline grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-b py-3',
              'md:grid-cols-[5rem_minmax(0,1fr)_8rem_minmax(0,14rem)] md:py-1.5',
            )}
          >
            <span className="text-muted-foreground order-3 font-mono text-xs tabular-nums md:order-none">
              {formatDay(t.txnDate)}
            </span>
            <span className="order-1 min-w-0 md:order-none">
              <span className="block truncate text-sm" title={t.merchant}>
                {t.merchant}
              </span>
              <span
                className="text-muted-foreground hidden truncate font-mono text-[11px] md:block"
                title={t.vpa}
              >
                {t.vpa}
              </span>
            </span>
            <span
              className={cn(
                'order-2 text-right font-mono text-sm tabular-nums md:order-none',
                t.direction === 'CREDIT' && 'text-muted-foreground',
              )}
            >
              {t.direction === 'CREDIT' ? '+' : ''}
              {formatAmount(t.amount)}
            </span>
            <span className="order-4 -mr-2.5 min-w-0 justify-self-end md:order-none md:mr-0 md:justify-self-stretch">
              <CategoryCombobox
                ref={(el) => {
                  if (el) cells.current.set(t.id, el);
                  else cells.current.delete(t.id);
                }}
                transaction={t}
                categories={categories}
                onSave={(category) => {
                  onTag(t, category);
                  // Keyboard flow: after saving, jump to the next row.
                  requestAnimationFrame(() => {
                    focusRow(index + 1);
                  });
                }}
                onNavigate={(dir) => {
                  focusRow(index + dir);
                }}
              />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
