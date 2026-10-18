import { Check, ChevronDown, Plus, X } from '@/components/icons/lucide';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { api } from '@/lib/api';
import { KIND_LABEL, bankFor, maskLast4 } from '@/lib/banks';
import { toRef, type Catalog, type FlatCategory } from '@/lib/categories';
import { formatAmount, formatDay, formatTime, formatVendor, plural } from '@/lib/format';
import { DURATION, EASE_OUT, SPRING } from '@/lib/motion';
import type { CategoryNode, CategoryRef, Transaction } from '@/lib/types';
import { cn } from '@/lib/utils';
import { CategoryPicker } from './CategoryPicker';
import { CreateCategoryForm, type NewCategoryInput } from './CreateCategoryForm';

export interface TagSheetResult {
  category: CategoryRef;
  note: string | null;
  applyToVendor: boolean;
}

interface Props {
  transaction: Transaction;
  /** Already limited to categories that fit this payment's direction. */
  catalog: Catalog;
  suggestion: FlatCategory | null;
  initialQuery?: string;
  onConfirm: (result: TagSheetResult) => void;
  /** Closed without saving. */
  onClose: () => void;
  onCreateCategory: (input: NewCategoryInput) => Promise<CategoryNode>;
}

/**
 * The full "tag transaction" picker: a dialog on desktop, a bottom drawer on mobile.
 * Lazy-loaded from the ledger, so it costs nothing until someone opens it.
 */
export default function TagSheet(props: Props) {
  const wide = useMediaQuery('(min-width: 768px)');
  const [creating, setCreating] = useState(false);
  const [initialName, setInitialName] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const body = (
    <SheetBody
      {...props}
      creating={creating}
      initialName={initialName}
      setCreating={(next, name = '') => {
        setInitialName(name);
        setCreating(next);
      }}
      searchRef={searchRef}
      wide={wide}
    />
  );
  const keepFormOnEscape = (e: Event) => {
    if (creating) {
      e.preventDefault();
      setCreating(false);
    }
  };

  if (wide) {
    return (
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) props.onClose();
        }}
      >
        <DialogContent
          showCloseButton={false}
          onEscapeKeyDown={keepFormOnEscape}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            searchRef.current?.focus();
          }}
          className="flex max-h-[88dvh] w-full gap-0 overflow-hidden p-0 sm:max-w-2xl"
        >
          <DialogDescription className="sr-only">
            choose a category for {formatVendor(props.transaction.merchant)}.
          </DialogDescription>
          {body}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer
      open
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      <DrawerContent
        onEscapeKeyDown={keepFormOnEscape}
        onOpenAutoFocus={(e) => {
          // Do not pop the on-screen keyboard open over the list.
          e.preventDefault();
        }}
        className="max-h-[92dvh] gap-0 overflow-hidden"
      >
        <DrawerDescription className="sr-only">
          choose a category for {formatVendor(props.transaction.merchant)}.
        </DrawerDescription>
        {body}
      </DrawerContent>
    </Drawer>
  );
}

function SheetBody({
  transaction: t,
  catalog,
  suggestion,
  initialQuery = '',
  onConfirm,
  onClose,
  onCreateCategory,
  creating,
  initialName,
  setCreating,
  searchRef,
  wide,
}: Props & {
  creating: boolean;
  initialName: string;
  setCreating: (next: boolean, name?: string) => void;
  searchRef: React.RefObject<HTMLInputElement | null>;
  wide: boolean;
}) {
  const reduced = useReducedMotion();
  const [selectedId, setSelectedId] = useState<string | null>(t.categoryId);
  const [query, setQuery] = useState(initialQuery);
  const [note, setNote] = useState(t.note ?? '');
  const [noteOpen, setNoteOpen] = useState(t.note !== null && t.note !== '');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [applyToVendor, setApplyToVendor] = useState(true);
  const [related, setRelated] = useState<number | null>(null);
  const noteRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    api<{ count: number }>(`/transactions/${t.id}/related`).then(
      ({ count }) => {
        if (!cancelled) setRelated(count);
      },
      () => {
        if (!cancelled) setRelated(null);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [t.id]);

  useEffect(() => {
    if (noteOpen) noteRef.current?.focus();
  }, [noteOpen]);

  const selected = selectedId ? (catalog.byId.get(selectedId) ?? null) : null;

  function confirm(flat: FlatCategory | null = selected) {
    if (!flat) return;
    onConfirm({ category: toRef(flat), note: note.trim() || null, applyToVendor });
  }

  function selectAndConfirm(id: string) {
    setSelectedId(id);
    confirm(catalog.byId.get(id) ?? null);
  }

  // Typing anywhere in the sheet goes to the search field.
  function onKeyDownCapture(e: KeyboardEvent<HTMLDivElement>) {
    if (creating || e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
    const el = e.target as HTMLElement;
    if (
      el.matches('input, textarea, select') ||
      (e.key === ' ' && el.matches('[role="radio"], button'))
    ) {
      return;
    }
    searchRef.current?.focus();
  }

  const spring = reduced ? { duration: 0 } : SPRING;

  return (
    <div
      className="flex min-h-0 w-full flex-1 flex-col"
      onKeyDownCapture={onKeyDownCapture}
      onKeyDown={(e) => {
        // Enter confirms from anywhere that is not already handling it.
        const el = e.target as HTMLElement;
        const inNote = el.matches('input[type="text"]:not([role="searchbox"])');
        const inEmptySearch = el.matches('[role="searchbox"]') && query.trim() === '';
        if (e.key === 'Enter' && !creating && (inNote || inEmptySearch)) {
          e.preventDefault();
          confirm();
        }
      }}
    >
      <header className="border-hairline flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-6">
        <Button
          variant="outline"
          size="icon-sm"
          className="rounded-full"
          aria-label="close without tagging"
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </Button>
        {wide ? (
          <DialogTitle className="type-subheading text-lg">tag transaction</DialogTitle>
        ) : (
          <DrawerTitle className="type-subheading text-lg">tag transaction</DrawerTitle>
        )}
        <Button
          size="sm"
          disabled={!selected}
          aria-label={selected ? `tag as ${selected.node.name}` : 'pick a category to tag'}
          onClick={() => {
            confirm();
          }}
        >
          <Check aria-hidden="true" />
          tag
        </Button>
      </header>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6">
        <section aria-label="transaction" className="space-y-3">
          <div className="flex items-baseline justify-between gap-4">
            <p
              className="type-subheading min-w-0 truncate text-2xl"
              title={formatVendor(t.merchant)}
            >
              {formatVendor(t.merchant)}
            </p>
            <p className="text-muted-foreground shrink-0 font-mono text-xs">
              {formatDay(t.txnDate)}
              {formatTime(t.receivedAt, t.txnDate) && <> · {formatTime(t.receivedAt, t.txnDate)}</>}
            </p>
          </div>
          <p className="font-mono text-lg tabular-nums">
            {t.direction === 'CREDIT' ? '+' : ''}₹{formatAmount(t.amount)}
          </p>

          <div className="border-hairline divide-hairline divide-y rounded-2xl border">
            <div className="px-4 py-2.5">
              {noteOpen ? (
                <input
                  ref={noteRef}
                  type="text"
                  value={note}
                  maxLength={280}
                  onChange={(e) => {
                    setNote(e.target.value);
                  }}
                  aria-label="note"
                  placeholder="a note, for future you"
                  className="placeholder:text-muted-foreground focus-visible:ring-ring/50 w-full rounded-sm bg-transparent text-sm outline-none focus-visible:ring-[3px]"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setNoteOpen(true);
                  }}
                  className="text-brand focus-visible:ring-ring/50 flex items-center gap-1.5 rounded-sm font-mono text-xs outline-none focus-visible:ring-[3px]"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  add a note
                </button>
              )}
            </div>
            <div>
              <button
                type="button"
                aria-expanded={detailsOpen}
                onClick={() => {
                  setDetailsOpen((o) => !o);
                }}
                className="text-muted-foreground focus-visible:ring-ring/50 flex w-full items-center justify-between rounded-2xl px-4 py-2.5 font-mono text-xs outline-none focus-visible:ring-[3px]"
              >
                <span className="truncate">details · {formatVendor(t.merchant)}</span>
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    'size-3.5 transition-transform duration-200',
                    detailsOpen && 'rotate-180',
                  )}
                />
              </button>
              <AnimatePresence initial={false}>
                {detailsOpen && (
                  <motion.dl
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{
                      height: spring,
                      opacity: { duration: reduced ? 0 : DURATION.base },
                    }}
                    className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 overflow-hidden px-4 pt-0.5 font-mono text-xs"
                  >
                    <Detail label="merchant" value={formatVendor(t.merchant)} />
                    <Detail label="vpa" value={t.vpa} />
                    <Detail label="upi ref" value={t.upiRef ?? 'none'} />
                    <Detail
                      label="paid from"
                      value={
                        t.account
                          ? `${bankFor(t.account.bank).shortName} ${KIND_LABEL[t.account.kind]} ${maskLast4(t.account.last4)}`
                          : 'not linked'
                      }
                      last
                    />
                  </motion.dl>
                )}
              </AnimatePresence>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 px-1">
            <div className="min-w-0">
              <p id="apply-label" className="text-sm">
                apply to all {formatVendor(t.merchant)} payments
              </p>
              <p className="text-muted-foreground font-mono text-xs">
                {!applyToVendor
                  ? 'only this payment changes'
                  : related === null
                    ? 'and the next ones from this vendor'
                    : related === 0
                      ? 'no other payments from this vendor yet'
                      : `also applies to ${plural(related, 'other payment')}`}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={applyToVendor}
              aria-labelledby="apply-label"
              onClick={() => {
                setApplyToVendor((v) => !v);
              }}
              className={cn(
                'ease-haven focus-visible:ring-ring/50 relative h-6 w-10 shrink-0 rounded-full border transition-colors duration-200 outline-none focus-visible:ring-[3px]',
                applyToVendor ? 'border-brand' : 'border-neutral-dot',
              )}
            >
              <span
                className={cn(
                  'ease-haven absolute top-1/2 left-0.5 size-4 -translate-y-1/2 rounded-full transition-[transform,background-color] duration-200',
                  applyToVendor ? 'bg-brand translate-x-4' : 'bg-neutral-dot translate-x-0',
                )}
              />
            </button>
          </div>
        </section>

        <AnimatePresence mode="wait" initial={false}>
          {creating ? (
            <motion.div
              key="create"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduced ? 0 : DURATION.base, ease: EASE_OUT }}
              className="border-hairline rounded-2xl border p-4"
            >
              <CreateCategoryForm
                catalog={catalog}
                initialName={initialName}
                submitLabel="create and select"
                onCreate={onCreateCategory}
                onCreated={(node) => {
                  setCreating(false);
                  setQuery('');
                  setSelectedId(node.id);
                }}
                onCancel={() => {
                  setCreating(false);
                }}
              />
            </motion.div>
          ) : (
            <motion.div
              key="pick"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduced ? 0 : DURATION.base, ease: EASE_OUT }}
            >
              <CategoryPicker
                catalog={catalog}
                selectedId={selectedId}
                suggestion={suggestion}
                query={query}
                onQueryChange={setQuery}
                onSelect={setSelectedId}
                onSelectAndConfirm={selectAndConfirm}
                onCreate={() => {
                  setCreating(true, query.trim());
                }}
                searchRef={searchRef}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function Detail({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn('min-w-0 break-all', last && 'pb-3')}>{value}</dd>
    </>
  );
}
