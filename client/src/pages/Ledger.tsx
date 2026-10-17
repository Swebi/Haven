import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Wordmark } from '@/components/Wordmark';
import { Dot } from '@/components/Dot';
import { MonthPicker } from '@/components/MonthPicker';
import { OverviewSection } from '@/components/OverviewSection';
import { ProfilePanel } from '@/components/ProfilePanel';
import { SectionLabel } from '@/components/SectionLabel';
import { SummarySkeleton, TransactionsSkeleton } from '@/components/Skeleton';
import { SyncStage, type SyncOutcome } from '@/components/SyncStage';
import { InlineError, SummarySection } from '@/components/SummarySection';
import { SyncButton } from '@/components/SyncButton';
import { ThemeToggle } from '@/components/ThemeToggle';
import { TransactionList } from '@/components/TransactionList';
import type { NewCategoryInput } from '@/components/CreateCategoryForm';
import { Button } from '@/components/ui/button';
import { useApi } from '@/hooks/useApi';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSync } from '@/hooks/useSync';
import { ApiError, api, errorMessage } from '@/lib/api';
import { buildCatalog } from '@/lib/categories';
import { currentMonth, formatMonth, isMonth, plural } from '@/lib/format';
import { DURATION, EASE_OUT } from '@/lib/motion';
import type {
  CategoriesResponse,
  CategoryNode,
  CategoryRef,
  GoogleStatus,
  MonthInfo,
  Overview,
  QuipStats,
  Summary,
  SyncStatus,
  Transaction,
} from '@/lib/types';

const GOOGLE_REDIRECT_MESSAGES: Record<string, string> = {
  denied: 'Gmail was not connected because access was declined on the Google screen.',
  invalid_state: 'That Google sign-in link expired. Press connect gmail to start again.',
  no_refresh_token:
    'Google did not grant offline access. Remove Haven under Google Account → Security → Third-party access, then connect again.',
  missing_scope:
    'Haven needs permission to read Gmail. Tick the Gmail box on the Google screen and connect again.',
  exchange_failed: 'Google sign-in could not be completed. Press connect gmail to try again.',
};

export function Ledger() {
  const [params, setParams] = useSearchParams();
  // metaVersion reloads everything derived from transactions; txnVersion reloads the list itself.
  const [metaVersion, setMetaVersion] = useState(0);
  const [txnVersion, setTxnVersion] = useState(0);
  // How the last sync ended. The sync stage shows it, then closes itself.
  const [outcome, setOutcome] = useState<SyncOutcome | null>(null);
  const [wash, setWash] = useState<{ ids: ReadonlySet<string>; n: number }>({
    ids: new Set(),
    n: 0,
  });
  const [celebrating, setCelebrating] = useState(false);
  const reduced = useReducedMotion();

  const months = useApi<{ months: MonthInfo[] }>('/months', metaVersion);
  const google = useApi<GoogleStatus>('/google/status', metaVersion);
  const categories = useApi<CategoriesResponse>('/categories', metaVersion);
  const catalog = useMemo(
    () => buildCatalog(categories.data?.categories ?? [], categories.data?.recent ?? []),
    [categories.data],
  );

  const monthList = useMemo(() => months.data?.months ?? [], [months.data]);
  // The ONE selected month. It lives in the URL (?month=YYYY-MM) so refresh and back/forward
  // work. Default: this month, or the newest month with payments if this one has none yet.
  const urlMonth = params.get('month');
  const month = isMonth(urlMonth)
    ? urlMonth
    : (monthList.find((m) => m.month === currentMonth())?.month ?? monthList[0]?.month ?? null);
  const untaggedOnly = params.get('untagged') === '1';
  const untaggedCount = monthList.find((m) => m.month === month)?.untagged ?? 0;

  // The summary keeps its numbers while the next month loads (dimmed, then they roll to the
  // new values). The list drops its rows when the month changes, so a skeleton shows instead
  // of another month's payments.
  const summary = useApi<Summary>(month ? `/summary?month=${month}` : null, metaVersion, 'summary');
  // The overview refetches silently (after every tag and every sync): it keeps its data, so
  // nothing blanks, and the chart only changes when the numbers do.
  const overview = useApi<Overview>(
    month ? `/overview?month=${month}` : null,
    metaVersion,
    'overview',
  );
  const txns = useApi<{ transactions: Transaction[] }>(
    month ? `/transactions?month=${month}${untaggedOnly ? '&untagged=1' : ''}` : null,
    txnVersion,
    month,
  );

  const reloadAll = useCallback(() => {
    setMetaVersion((v) => v + 1);
    setTxnVersion((v) => v + 1);
  }, []);

  /** Filters replace the history entry; a new month pushes one so back/forward step through. */
  const updateParams = useCallback(
    (changes: Record<string, string | null>, push = false) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(changes)) {
            if (v === null) next.delete(k);
            else next.set(k, v);
          }
          return next;
        },
        { replace: !push },
      );
    },
    [setParams],
  );

  const selectMonth = useCallback(
    (m: string) => {
      if (m !== month) updateParams({ month: m }, true);
    },
    [month, updateParams],
  );

  const onSyncFinished = useCallback(
    (s: SyncStatus) => {
      if (s.state === 'completed' && s.result) {
        setOutcome({ kind: 'done', stored: s.result.stored });
        setCelebrating(true);
        if (s.month && s.result.stored > 0) selectMonth(s.month);
      } else if (s.state === 'failed') {
        setOutcome({ kind: 'failed', error: s.error ?? 'The worker reported no reason.' });
      }
      reloadAll();
    },
    [reloadAll, selectMonth],
  );
  const sync = useSync(onSyncFinished);

  // A finished sync stays on screen for a beat, then the stage closes. A failure stays
  // until the user retries.
  useEffect(() => {
    if (outcome?.kind !== 'done') return;
    const id = setTimeout(() => {
      setOutcome(null);
    }, 1600);
    return () => {
      clearTimeout(id);
    };
  }, [outcome]);

  // The account avatar is happy for about 2 seconds after a sync finishes.
  useEffect(() => {
    if (!celebrating) return;
    const id = setTimeout(() => {
      setCelebrating(false);
    }, 2000);
    return () => {
      clearTimeout(id);
    };
  }, [celebrating]);

  // Result of the Google OAuth round trip, passed back as ?google=connected|denied|error.
  const handledRedirect = useRef(false);
  useEffect(() => {
    const result = params.get('google');
    if (!result || handledRedirect.current) return;
    handledRedirect.current = true;
    if (result === 'connected') {
      toast.success('Gmail connected', {
        id: 'google',
        description: 'Importing your HDFC alerts now.',
      });
      sync.watch();
    } else {
      const reason = params.get('reason') ?? result;
      toast.error('Gmail is not connected', {
        id: 'google',
        description: GOOGLE_REDIRECT_MESSAGES[reason] ?? GOOGLE_REDIRECT_MESSAGES.exchange_failed,
      });
    }
    updateParams({ google: null, reason: null });
  }, [params, sync, updateParams]);

  function connectGmail() {
    api<{ url: string }>('/google/connect').then(
      ({ url }) => {
        window.location.assign(url);
      },
      (err: unknown) => {
        toast.error('Cannot start the Google connection', { description: errorMessage(err) });
      },
    );
  }

  async function disconnectGmail() {
    try {
      await api('/google', { method: 'DELETE' });
      toast('Gmail disconnected', { description: 'Imported payments are kept.' });
      setMetaVersion((v) => v + 1);
    } catch (err) {
      toast.error('Gmail is still connected', { description: errorMessage(err) });
    }
  }

  function startSync(target: string | null) {
    setOutcome(null);
    sync.start(target).catch((err: unknown) => {
      toast.error('Sync did not start', { description: errorMessage(err) });
      if (err instanceof ApiError && err.code === 'needs_reconnect') setMetaVersion((v) => v + 1);
    });
  }

  async function createCategory(input: NewCategoryInput): Promise<CategoryNode> {
    const { category } = await api<{ category: CategoryNode }>('/categories', {
      method: 'POST',
      body: input,
    });
    setMetaVersion((v) => v + 1);
    return category;
  }

  function tag(
    t: Transaction,
    category: CategoryRef | null,
    options: { note?: string | null; applyToVendor?: boolean } = {},
  ) {
    const applyToVendor = options.applyToVendor ?? true;
    const noteChange = options.note === undefined ? {} : { note: options.note };
    // Optimistic: mirror the server rule locally so the keyboard flow never waits.
    const changed = new Set<string>();
    const rulesApply = (x: Transaction) =>
      category !== null &&
      applyToVendor &&
      x.id !== t.id &&
      x.merchantKey === t.merchantKey &&
      x.taggedBy !== 'USER';
    for (const x of txns.data?.transactions ?? []) {
      if (x.id === t.id || rulesApply(x)) changed.add(x.id);
    }
    setWash((w) => ({ ids: changed, n: w.n + 1 }));
    txns.setData((d) =>
      d
        ? {
            transactions: d.transactions
              .map((x) => {
                if (x.id === t.id) {
                  return {
                    ...x,
                    ...noteChange,
                    category,
                    categoryId: category?.id ?? null,
                    taggedBy: category ? ('USER' as const) : null,
                  };
                }
                if (rulesApply(x)) {
                  return {
                    ...x,
                    category,
                    categoryId: category?.id ?? null,
                    taggedBy: 'RULE' as const,
                  };
                }
                return x;
              })
              // With "only untagged" on, a tagged row leaves the list (it collapses out).
              .filter((x) => !(untaggedOnly && x.categoryId !== null)),
          }
        : d,
    );
    api<{ updatedOthers: number }>(`/transactions/${t.id}`, {
      method: 'PATCH',
      body: { categoryId: category?.id ?? null, applyToVendor, ...noteChange },
    }).then(
      ({ updatedOthers }) => {
        toast(
          category
            ? `Tagged ${t.merchant} as ${category.name}${updatedOthers > 0 ? `, and ${plural(updatedOthers, 'other payment')}` : ''}`
            : `Cleared the category for ${t.merchant}`,
        );
        setMetaVersion((v) => v + 1);
      },
      (err: unknown) => {
        toast.error(`${t.merchant} was not tagged`, { description: errorMessage(err) });
        setTxnVersion((v) => v + 1);
      },
    );
  }

  const connected = google.data?.connected === true && google.data.status === 'ACTIVE';
  // The stage never shows when Gmail needs reconnecting: the banner carries that.
  const needsReconnect = google.data?.status === 'NEEDS_RECONNECT';
  const stageOpen = !needsReconnect && (sync.running || outcome !== null);
  const quipStats = useApi<QuipStats>(
    stageOpen ? `/stats/quips?month=${sync.status?.month ?? month ?? currentMonth()}` : null,
  );

  return (
    <div className="min-h-dvh">
      <header className="border-hairline bg-background/95 supports-[backdrop-filter]:bg-background/85 sticky top-0 z-20 border-b backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-8">
          <Wordmark />
          <div className="ml-auto flex items-center gap-1.5">
            <SyncButton
              status={sync.status}
              running={sync.running}
              succeeded={outcome?.kind === 'done'}
              disabled={!connected}
              onSync={startSync}
            />
            <ThemeToggle />
            <ProfilePanel
              google={google.data}
              syncing={sync.running}
              celebrating={celebrating}
              onConnect={connectGmail}
              onDisconnect={disconnectGmail}
            />
          </div>
        </div>
      </header>

      {/* A broken connection is never silent: this banner plus the dot on the avatar. */}
      {needsReconnect && (
        <div className="border-hairline bg-muted border-b" role="status">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 sm:px-8">
            <p className="flex items-center gap-2 font-mono text-xs">
              <Dot tone="accent" />
              gmail needs reconnecting. new payments won't sync until you do.
            </p>
            <Button size="xs" className="px-3" onClick={connectGmail}>
              reconnect
            </Button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-6xl space-y-14 px-4 pt-5 pb-24 sm:px-8">
        <SyncStage
          running={stageOpen && sync.running}
          progress={sync.status?.progress ?? null}
          outcome={stageOpen ? outcome : null}
          stats={quipStats.data}
          onRetry={() => {
            startSync(sync.status?.month ?? null);
          }}
        />

        {months.error ? (
          <InlineError message={`Your ledger did not load: ${months.error}`} onRetry={reloadAll} />
        ) : !months.data ? (
          <div className="space-y-14" role="status" aria-label="Loading your ledger">
            <SummarySkeleton />
            <TransactionsSkeleton />
          </div>
        ) : !month || monthList.length === 0 ? (
          <EmptyLedger google={google.data} syncing={sync.running} onConnect={connectGmail} />
        ) : (
          <>
            <OverviewSection
              month={month}
              overview={overview.data}
              error={overview.error}
              onRetry={() => {
                setMetaVersion((v) => v + 1);
              }}
              onSelect={selectMonth}
            />

            <SummarySection
              month={month}
              summary={summary.data}
              aside={<MonthPicker months={monthList} value={month} onChange={selectMonth} />}
              loading={summary.loading}
              error={summary.error}
              onRetry={() => {
                setMetaVersion((v) => v + 1);
              }}
            />

            <section aria-labelledby="transactions-heading" className="space-y-2">
              <SectionLabel
                index="03"
                id="transactions-heading"
                aside={
                  <div className="flex items-center gap-3">
                    {txns.data && (
                      <span className="label-mono whitespace-nowrap tabular-nums">
                        {plural(
                          txns.data.transactions.length,
                          untaggedOnly ? 'untagged payment' : 'payment',
                        )}
                      </span>
                    )}
                    <Button
                      variant={untaggedOnly ? 'default' : 'outline'}
                      size="xs"
                      className="px-3"
                      aria-pressed={untaggedOnly}
                      onClick={() => {
                        updateParams({ untagged: untaggedOnly ? null : '1' });
                      }}
                    >
                      {!untaggedOnly && untaggedCount > 0 && <Dot tone="accent" />}
                      only untagged <span className="tabular-nums">({untaggedCount})</span>
                    </Button>
                  </div>
                }
              >
                transactions
              </SectionLabel>

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={month}
                  initial={{ opacity: 0, y: reduced ? 0 : 6 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    transition: { duration: DURATION.base, ease: EASE_OUT },
                  }}
                  exit={{
                    opacity: 0,
                    y: reduced ? 0 : -6,
                    transition: { duration: DURATION.fast },
                  }}
                >
                  {txns.error ? (
                    <InlineError
                      message={`Payments for ${formatMonth(month)} did not load: ${txns.error}`}
                      onRetry={() => {
                        setTxnVersion((v) => v + 1);
                      }}
                    />
                  ) : !txns.data ? (
                    <TransactionsSkeleton />
                  ) : txns.data.transactions.length === 0 ? (
                    <div className="space-y-3 py-10">
                      {untaggedOnly ? (
                        <>
                          <p className="type-subheading text-3xl">
                            Everything in {formatMonth(month)} is tagged.
                          </p>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              updateParams({ untagged: null });
                            }}
                          >
                            show all payments
                          </Button>
                        </>
                      ) : (
                        <>
                          <p className="type-subheading text-3xl">
                            No payments in {formatMonth(month)}.
                          </p>
                          <p className="text-muted-foreground text-sm">
                            Pick another month, or rescan this one from the sync menu.
                          </p>
                        </>
                      )}
                    </div>
                  ) : (
                    <>
                      <TransactionList
                        transactions={txns.data.transactions}
                        catalog={catalog}
                        dimmed={txns.loading}
                        collapseTagged={untaggedOnly}
                        washIds={wash.ids}
                        washKey={wash.n}
                        onTag={tag}
                        onCreateCategory={createCategory}
                      />
                      <p className="label-mono hidden pt-4 md:block">
                        tab or ↑ ↓ to move · start typing to tag · enter to save and go to the next
                        row
                      </p>
                    </>
                  )}
                </motion.div>
              </AnimatePresence>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function EmptyLedger({
  google,
  syncing,
  onConnect,
}: {
  google: GoogleStatus | null;
  syncing: boolean;
  onConnect: () => void;
}) {
  if (!google) return null;

  if (!google.connected) {
    return (
      <section className="max-w-xl space-y-6 py-10" aria-labelledby="empty-heading">
        <h1 id="empty-heading" className="type-heading text-5xl sm:text-6xl">
          Connect Gmail to start your ledger.
        </h1>
        <p className="text-muted-foreground">
          Haven reads HDFC Bank UPI alert emails with read-only access and turns each one into a
          payment you can tag. It never sends, deletes or changes anything in your mailbox.
        </p>
        <Button size="lg" onClick={onConnect}>
          connect gmail
        </Button>
      </section>
    );
  }

  if (google.status === 'NEEDS_RECONNECT') {
    return (
      <section className="max-w-xl space-y-6 py-10">
        <h1 className="type-heading text-5xl">Reconnect Gmail to import.</h1>
        <p className="text-muted-foreground">
          Google no longer accepts Haven's access to {google.googleEmail}. Reconnect to resume
          syncing.
        </p>
        <Button size="lg" onClick={onConnect}>
          reconnect gmail
        </Button>
      </section>
    );
  }

  if (syncing) {
    return (
      <section className="max-w-xl space-y-4 py-10" role="status">
        <h1 className="type-heading text-5xl">Importing your alerts…</h1>
        <p className="text-muted-foreground text-sm">
          Progress shows in the panel above. This page updates on its own.
        </p>
      </section>
    );
  }

  return (
    <section className="max-w-xl space-y-4 py-10">
      <h1 className="type-heading text-5xl">No payments imported yet.</h1>
      <p className="text-muted-foreground">
        Haven looks for UPI debit alerts from alerts@hdfcbank.bank.in and alerts@hdfcbank.net in{' '}
        {google.googleEmail}. Press sync to check for new mail, or pick a month from the sync menu
        to rescan it.
      </p>
    </section>
  );
}
