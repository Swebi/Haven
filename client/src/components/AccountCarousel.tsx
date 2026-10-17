import { RotateCcw } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { errorMessage } from '@/lib/api';
import { KIND_LABEL, bankFor, maskLast4 } from '@/lib/banks';
import { formatDay, plural } from '@/lib/format';
import type { Account } from '@/lib/types';
import { cn } from '@/lib/utils';
import { BankMark } from './BankMark';

/** "2026-09-25" -> "25 Sep 26" (three-letter month: en-GB would write "Sept"). */
const shortDate = (date: string) => `${formatDay(date).slice(0, 6)} ${date.slice(2, 4)}`;

/** The mark on a card face. Larger than the 28px default; still crisp from the 512px source. */
const CARD_MARK = 36;

interface Props {
  accounts: Account[];
  /** The account or card the ledger is filtered to, or null for all of them. */
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onRename: (id: string, nickname: string | null) => Promise<void>;
}

/**
 * Every bank account and card as a flat card face (last 4 only), in a row that scrolls
 * sideways. Pressing a card filters the chart, the summary and the transactions to it;
 * pressing it again shows everything. The corner button flips it to its details.
 */
export function AccountCarousel({ accounts, selectedId, onSelect, onRename }: Props) {
  if (accounts.length === 0) return null;
  return (
    <div className="space-y-3">
      <p className="label-mono">accounts and cards</p>
      <ul
        aria-label="Accounts and cards"
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:-mx-8 sm:scroll-px-8 sm:px-8"
      >
        {accounts.map((a) => (
          <li key={a.id} className="w-60 shrink-0 snap-start sm:w-64">
            <CardFace
              account={a}
              selected={a.id === selectedId}
              onSelect={() => {
                onSelect(a.id === selectedId ? null : a.id);
              }}
              onRename={onRename}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function CardFace({
  account: a,
  selected,
  onSelect,
  onRename,
}: {
  account: Account;
  selected: boolean;
  onSelect: () => void;
  onRename: (id: string, nickname: string | null) => Promise<void>;
}) {
  const [flipped, setFlipped] = useState(false);
  const bank = bankFor(a.bank);
  const title = a.nickname ?? bank.name;
  const number = maskLast4(a.last4);

  return (
    <div className="[perspective:1200px]">
      <div
        className={cn(
          'ease-haven relative aspect-[1.586] transition-transform duration-[var(--dur-slow)] [transform-style:preserve-3d]',
          flipped && '[transform:rotateY(180deg)]',
        )}
      >
        {/* Front */}
        <div
          inert={flipped}
          className={cn(
            'bg-card border-hairline ease-haven absolute inset-0 flex flex-col justify-between rounded-xl border p-4 transition-colors duration-200 [backface-visibility:hidden]',
            selected && 'border-brand',
          )}
        >
          <button
            type="button"
            aria-pressed={selected}
            aria-label={`${title}, ${KIND_LABEL[a.kind]} ${number}, ${plural(a.paymentCount, 'payment')}. ${selected ? 'Show all accounts' : 'Show only this one'}`}
            onClick={onSelect}
            className="focus-visible:ring-ring/50 absolute inset-0 rounded-xl outline-none focus-visible:ring-[3px]"
          />
          <div className="pointer-events-none flex items-start justify-between gap-3">
            <BankMark bank={a.bank} size={CARD_MARK} />
            <div className="space-y-1 text-right">
              <p className="label-mono flex items-center justify-end gap-2">
                {selected && <span aria-hidden="true" className="bg-brand size-1.5 rounded-full" />}
                {KIND_LABEL[a.kind]}
              </p>
              <p className="text-muted-foreground font-mono text-[11px] tabular-nums">
                {plural(a.paymentCount, 'payment')}
              </p>
            </div>
          </div>
          <div className="flex items-end justify-between gap-2">
            <div className="pointer-events-none min-w-0 space-y-0.5">
              <p className="font-mono text-lg tracking-wide tabular-nums">{number}</p>
              <p className="truncate text-sm">{title}</p>
            </div>
            <Button
              variant="ghost"
              size="icon-xs"
              className="text-muted-foreground relative -mr-1"
              aria-label={`Details for ${title}`}
              onClick={() => {
                setFlipped(true);
              }}
            >
              <RotateCcw strokeWidth={1.5} />
            </Button>
          </div>
        </div>

        {/* Back */}
        <div
          inert={!flipped}
          className={cn(
            'bg-card border-hairline absolute inset-0 flex [transform:rotateY(180deg)] flex-col gap-2 rounded-xl border p-3 [backface-visibility:hidden]',
            selected && 'border-brand',
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <BankMark bank={a.bank} />
            <Button
              variant="ghost"
              size="icon-xs"
              className="text-muted-foreground"
              aria-label={`Back to ${title}`}
              onClick={() => {
                setFlipped(false);
              }}
            >
              <RotateCcw strokeWidth={1.5} />
            </Button>
          </div>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 font-mono text-[11px]">
            <dt className="text-muted-foreground">{KIND_LABEL[a.kind]}</dt>
            <dd className="tabular-nums">{number}</dd>
            <dt className="text-muted-foreground">used</dt>
            <dd className="truncate tabular-nums">
              {a.firstPaymentDate && a.lastPaymentDate
                ? `${shortDate(a.firstPaymentDate)} ${String.fromCharCode(0x2013)} ${shortDate(a.lastPaymentDate)}`
                : 'no payments yet'}
            </dd>
          </dl>
          <NicknameForm
            account={a}
            onRename={onRename}
            onSaved={() => {
              setFlipped(false);
            }}
          />
        </div>
      </div>
    </div>
  );
}

function NicknameForm({
  account,
  onRename,
  onSaved,
}: {
  account: Account;
  onRename: (id: string, nickname: string | null) => Promise<void>;
  onSaved: () => void;
}) {
  const [value, setValue] = useState(account.nickname ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inputId = `nickname-${account.id}`;

  async function submit(e: SyntheticEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onRename(account.id, value.trim() || null);
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="mt-auto space-y-1">
      <label htmlFor={inputId} className="sr-only">
        Nickname
      </label>
      <div className="flex items-center gap-2">
        <Input
          id={inputId}
          value={value}
          maxLength={24}
          placeholder="nickname"
          autoComplete="off"
          className="h-7 font-mono text-xs"
          aria-invalid={error !== null || undefined}
          aria-describedby={error ? `${inputId}-error` : undefined}
          onChange={(e) => {
            setValue(e.target.value);
          }}
        />
        <Button type="submit" size="xs" className="px-3" disabled={saving}>
          save
        </Button>
      </div>
      {error && (
        <p id={`${inputId}-error`} className="text-danger font-mono text-[11px]" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
