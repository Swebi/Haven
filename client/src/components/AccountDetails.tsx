import { useRef, useState, type KeyboardEvent } from 'react';
import { errorMessage } from '@/lib/api';
import { currentMonth } from '@/lib/format';
import type { Account } from '@/lib/types';
import { cn } from '@/lib/utils';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "2025-10-14" -> "14 oct 2025"; the year is left out for this year: "16 oct". */
function detailDate(date: string): string {
  const [y = '', m = '1', d = '1'] = date.split('-');
  const day = `${Number(d)} ${MONTHS[Number(m) - 1] ?? ''}`;
  return y === currentMonth().slice(0, 4) ? day : `${day} ${y}`;
}

/**
 * The secondary facts about an account or card: first and last payment and the payment count.
 * They live on a card's back face or in a strip's details popover, never on the front.
 */
export function AccountFacts({ account: a, tone }: { account: Account; tone: 'card' | 'page' }) {
  const muted = tone === 'card' ? 'text-card-ink-muted' : 'text-muted-foreground';
  const rows: [string, string][] = a.firstPaymentDate
    ? [
        ['first payment', detailDate(a.firstPaymentDate)],
        ['last payment', a.lastPaymentDate ? detailDate(a.lastPaymentDate) : ''],
        ['payments', String(a.paymentCount)],
      ]
    : [['payments', 'none linked yet']];
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className={muted}>{label}</dt>
          <dd className="truncate tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The "rename" pill. Pressed, it becomes an input (max 24 characters): Enter saves through the
 * existing PATCH, Esc cancels (and stops there, so it never also closes the card or popover).
 */
export function RenameControl({
  account,
  onRename,
  tone,
}: {
  account: Account;
  onRename: (id: string, nickname: string | null) => Promise<void>;
  tone: 'card' | 'page';
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(account.nickname ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const pillRef = useRef<HTMLButtonElement>(null);
  const inputId = `nickname-${account.id}-${tone}`;
  const pill = cn(
    'focus-visible:ring-ring/50 inline-flex h-6 items-center rounded-full border px-3 font-mono text-[11px] lowercase outline-none focus-visible:ring-[3px]',
    tone === 'card'
      ? 'border-card-ink/25 text-card-ink hover:bg-card-ink/10'
      : 'border-hairline hover:bg-muted',
  );

  /** Back to the pill, with focus on it, so the keyboard user stays inside the card or popover. */
  function close() {
    setEditing(false);
    requestAnimationFrame(() => {
      pillRef.current?.focus();
    });
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await onRename(account.id, value.trim() || null);
      close();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!saving) void save();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setValue(account.nickname ?? '');
      setError(null);
      close();
    }
  }

  if (!editing) {
    return (
      <button
        ref={pillRef}
        type="button"
        className={pill}
        onClick={() => {
          setValue(account.nickname ?? '');
          setEditing(true);
        }}
      >
        rename
      </button>
    );
  }

  return (
    <div className="space-y-1">
      <label htmlFor={inputId} className="sr-only">
        Nickname, enter to save, escape to cancel
      </label>
      <input
        id={inputId}
        // Opened by the user's own press, so taking focus is expected.
        autoFocus
        value={value}
        maxLength={24}
        placeholder="nickname"
        autoComplete="off"
        disabled={saving}
        aria-invalid={error !== null || undefined}
        aria-describedby={error ? `${inputId}-error` : undefined}
        onKeyDown={onKeyDown}
        onFocus={(e) => {
          e.currentTarget.select();
        }}
        onChange={(e) => {
          setValue(e.target.value);
        }}
        className={cn(
          pill,
          'w-full max-w-48 normal-case',
          tone === 'card' ? 'placeholder:text-card-ink-muted bg-transparent' : 'bg-background',
        )}
      />
      {error && (
        <p
          id={`${inputId}-error`}
          role="alert"
          className={cn('font-mono text-[11px]', tone === 'card' ? 'text-card-ink' : 'text-danger')}
        >
          {error}
        </p>
      )}
    </div>
  );
}
