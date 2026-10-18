import { AnimatePresence, motion } from 'motion/react';
import { memo, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { KIND_LABEL, bankFor } from '@/lib/banks';
import { DURATION, EASE_OUT, SPRING } from '@/lib/motion';
import type { Account } from '@/lib/types';
import { AccountStrip, AllAccountsStrip, type RadioProps } from './AccountStrip';
import { CardCarousel } from './CardCarousel';
import { Skeleton } from './Skeleton';

/** Bank account strips shown before "show all (N)". */
const VISIBLE_STRIPS = 3;
const ALL = 'all';

interface Props {
  /** Null while loading. */
  accounts: Account[] | null;
  /** The account or card the ledger is scoped to, or null for all of them. */
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onRename: (id: string, nickname: string | null) => Promise<void>;
}

/**
 * The account scope picker in 01 overview. ONE radiogroup: an "all accounts" strip, a slim
 * strip per bank account, then the credit and debit cards as card faces in a carousel. Arrow
 * keys move the selection through all of them in DOM order (roving tabindex). Bank accounts
 * are strips, not cards: they have no physical card, and slim rows keep the column short.
 */
export const AccountsBlock = memo(function AccountsBlock({
  accounts,
  selectedId,
  onSelect,
  onRename,
}: Props) {
  const group = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const reduced = useReducedMotion();

  if (!accounts) return <AccountsSkeleton />;

  const banks = accounts.filter((a) => a.kind === 'ACCOUNT');
  const cards = accounts.filter((a) => a.kind !== 'ACCOUNT');
  const selectedKey = accounts.some((a) => a.id === selectedId) ? (selectedId ?? ALL) : ALL;
  // A selected account behind "show all" keeps the list open, so the checked radio is visible.
  const open = expanded || banks.findIndex((a) => a.id === selectedId) >= VISIBLE_STRIPS;
  const extra = banks.slice(VISIBLE_STRIPS);

  const select = (key: string) => {
    onSelect(key === ALL ? null : key);
  };

  const radio = (key: string, label: string): RadioProps => ({
    role: 'radio',
    'aria-checked': key === selectedKey,
    'aria-label': label,
    tabIndex: key === selectedKey ? 0 : -1,
    'data-radio-key': key,
    onClick: () => {
      if (key !== selectedKey) select(key);
    },
  });

  const bankRadio = (a: Account) =>
    radio(
      a.id,
      `${a.nickname ? `${a.nickname}, ` : ''}${bankFor(a.bank).name} bank account ending ${a.last4}`,
    );

  const cardRadio = (a: Account, i: number) =>
    radio(
      a.id,
      `${a.nickname ? `${a.nickname}, ` : ''}${bankFor(a.bank).name} ${KIND_LABEL[a.kind]} ending ${a.last4}, ${i + 1} of ${cards.length}${a.id === selectedKey ? ', selected' : ''}`,
    );

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement;
    if (target.getAttribute('role') !== 'radio' || !group.current) return;
    const items = Array.from(group.current.querySelectorAll<HTMLElement>('[data-radio-key]'));
    const i = items.indexOf(target);
    const n = items.length;
    let next: number;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowRight':
        next = (i + 1) % n;
        break;
      case 'ArrowUp':
      case 'ArrowLeft':
        next = (i - 1 + n) % n;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = n - 1;
        break;
      case ' ':
        e.preventDefault();
        if (target.dataset.radioKey) select(target.dataset.radioKey);
        return;
      default:
        return;
    }
    e.preventDefault();
    const el = items[next];
    if (!el?.dataset.radioKey) return;
    select(el.dataset.radioKey);
    // The carousel slides a card into view itself; the page must not jump sideways first.
    el.focus({ preventScroll: true });
  }

  return (
    <div
      ref={group}
      role="radiogroup"
      aria-label="accounts and cards"
      onKeyDown={onKeyDown}
      className="min-w-0"
    >
      {/* Rhythm: 12px between strips, 24px before the cards, 12px to the pager dots. */}
      <div className="space-y-3">
        <AllAccountsStrip selected={selectedKey === ALL} radio={radio(ALL, 'All Accounts')} />
        {banks.slice(0, VISIBLE_STRIPS).map((a, i) => (
          <AccountStrip
            key={a.id}
            account={a}
            selected={a.id === selectedKey}
            radio={bankRadio(a)}
            index={i + 1}
            onRename={onRename}
          />
        ))}
      </div>

      <AnimatePresence initial={false}>
        {open && extra.length > 0 && (
          <motion.div
            key="more"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={
              reduced
                ? { duration: 0 }
                : { height: SPRING, opacity: { duration: DURATION.base, ease: EASE_OUT } }
            }
            className="overflow-hidden"
          >
            <div className="space-y-3 pt-3">
              {extra.map((a, i) => (
                <AccountStrip
                  key={a.id}
                  account={a}
                  selected={a.id === selectedKey}
                  radio={bankRadio(a)}
                  index={i + 1}
                  onRename={onRename}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {extra.length > 0 && (
        <Button
          variant="outline"
          size="xs"
          className="mt-3 px-3"
          aria-expanded={open}
          onClick={() => {
            setExpanded(!open);
          }}
        >
          {open ? 'show fewer' : `show all (${banks.length})`}
        </Button>
      )}

      {cards.length > 0 && (
        <div className="mt-6">
          <CardCarousel
            cards={cards}
            selectedId={selectedKey === ALL ? null : selectedKey}
            radioFor={cardRadio}
            onRename={onRename}
          />
        </div>
      )}

      {accounts.length === 0 && (
        <p className="text-muted-foreground mt-3 font-mono text-[11px]">
          no accounts or cards linked yet. they appear once a sync finds them.
        </p>
      )}
    </div>
  );
});

function AccountsSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="loading accounts and cards">
      <Skeleton className="h-14 w-full rounded-lg md:h-16" />
      <Skeleton className="h-14 w-full rounded-lg md:h-16" index={1} />
      <Skeleton className="mt-3 aspect-[1.586] w-full rounded-xl" index={2} />
    </div>
  );
}
