import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AccountsBlock } from '@/components/AccountsBlock';
import { DemoBanner, NoIndex } from '@/components/DemoBanner';
import { ExportButton } from '@/components/ExportButton';
import { BankMark } from '@/components/BankMark';
import { Wordmark } from '@/components/Wordmark';
import { Dot } from '@/components/Dot';
import { MonthPicker } from '@/components/MonthPicker';
import { OverviewSection } from '@/components/OverviewSection';
import { RangePicker } from '@/components/RangePicker';
import { SpendHeatmap } from '@/components/SpendHeatmap';
import { ProfilePanel } from '@/components/ProfilePanel';
import { SectionLabel } from '@/components/SectionLabel';
import { SummarySkeleton, TransactionsSkeleton } from '@/components/Skeleton';
import { SyncStage, type SyncOutcome } from '@/components/SyncStage';
import { InlineError, SummarySection } from '@/components/SummarySection';
import { SyncButton } from '@/components/SyncButton';
import { ThemeToggle } from '@/components/ThemeToggle';
import { TransactionList, type Sort } from '@/components/TransactionList';
import { preloadLedgerChunks } from '@/components/lazy-chunks';
import type { NewCategoryInput } from '@/components/CreateCategoryForm';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/auth-context';
import { useAiTagging } from '@/hooks/useAiTagging';
import { useApi } from '@/hooks/useApi';
import { useCore, useLedgerView } from '@/hooks/useLedger';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSync } from '@/hooks/useSync';
import { useTagging } from '@/hooks/useTagging';
import { ApiError, api, errorMessage } from '@/lib/api';
import { accountLabel, maskLast4 } from '@/lib/banks';
import { buildCatalog } from '@/lib/categories';
import {
  prefetch,
  refresh,
  reloadAll as storeReloadAll,
  retry,
  whenIdle,
  type View,
} from '@/lib/ledgerStore';
import { cn } from '@/lib/utils';
import { formatDayShort, inRange, isDay, todayIst, type DayRange } from '@/lib/day';
import { plural } from '@/lib/format';
import {
  defaultRange,
  explicitRange,
  isMonthRange,
  monthRange,
  overviewMonthFor,
  rangePhrase,
  resolveRange,
} from '@/lib/range';
import { DURATION, EASE_OUT } from '@/lib/motion';
import { X } from '@/components/icons/lucide';
import type {
  AiTagStatus,
  CategoryNode,
  CategoryRef,
  GoogleStatus,
  QuipStats,
  SyncStatus,
  Transaction,
} from '@/lib/types';

const GOOGLE_REDIRECT_MESSAGES: Record<string, string> = {
  denied: 'Gmail was not connected because access was declined on the Google screen.',
  invalid_state: 'that Google sign-in link expired. press connect gmail to start again.',
  no_refresh_token:
    'Google did not grant offline access. remove Haven under Google Account → Security → Third-party access, then connect again.',
  missing_scope:
    'Haven needs permission to read Gmail. tick the Gmail box on the Google screen and connect again.',
  exchange_failed: 'Google sign-in could not be completed. press connect gmail to try again.',
  demo: 'gmail is turned off in the demo.',
};

export function Ledger() {
  const { user } = useAuth();
  const isDemo = user?.isDemo === true;
  const [params, setParams] = useSearchParams();
  // How the last sync ended. The sync stage shows it, then closes itself.
  const [outcome, setOutcome] = useState<SyncOutcome | null>(null);
  const [wash, setWash] = useState<{ ids: ReadonlySet<string>; n: number }>({
    ids: new Set(),
    n: 0,
  });
  const [celebrating, setCelebrating] = useState(false);
  const reduced = useReducedMotion();

  // Months, Gmail, categories, accounts and the job states: one cached `core`, filled by the
  // same dashboard request as the figures (lib/ledgerStore.ts).
  const core = useCore();
  const { months, google, categories, accounts } = core;
  const catalog = useMemo(
    () => buildCatalog(categories.data?.categories ?? [], categories.data?.recent ?? []),
    [categories.data],
  );

  const monthList = useMemo(() => months.data?.months ?? [], [months.data]);
  const firstDate = months.data?.firstDate ?? null;
  // The ONE selected range, in the URL as ?from=YYYY-MM-DD&to=YYYY-MM-DD (IST days, both
  // inclusive) so refresh, sharing and back/forward work. Default: what the month picker used to
  // default to (this month, or the newest month with payments). Bad params fall back to it, `to`
  // is clamped to today, and an old ?month= link maps to that month. Every section below gets
  // this one range; none of them does its own date logic.
  const today = todayIst();
  const fallback = defaultRange(
    today,
    monthList.map((m) => m.month),
  );
  const explicit = explicitRange(params, today);
  const { range, fromLegacyMonth } = resolveRange(params, today, fallback);
  // The default depends on which months have payments, so until they are in, the request asks
  // the API for its default instead (the same rule) and the page shows its skeleton.
  const ready = months.data !== null;
  const viewRange = explicit || ready ? range : null;
  // ?day=YYYY-MM-DD (a heatmap click) narrows the transactions, and their counts, to one day
  // of the range. It never touches the hero or the category rows. A day outside the range is
  // ignored (and dropped when the range changes).
  const dayParam = params.get('day');
  const day = isDay(dayParam) && (viewRange === null || inRange(dayParam, range)) ? dayParam : null;
  const phrase = rangePhrase(range, today, firstDate);
  // What the transactions show: the day when one is picked, else the range.
  const listPhrase = day ? rangePhrase({ from: day, to: day }, today, firstDate) : phrase;
  // The list crossfades when the range or the day changes (not for filters or the sort).
  const listKey = `from=${range.from}&to=${range.to}${day ? `&day=${day}` : ''}`;
  // The overview keeps its six-month window. Its month (the chart highlight and the stat row)
  // follows the range: the range's month when it is exactly one calendar month, else the month
  // the range ends in. Clicking a month's bars selects that whole month as the range.
  const rangeMonth = isMonthRange(range, today) ? range.from.slice(0, 7) : null;
  const overviewMonth = overviewMonthFor(range, today);
  const untaggedOnly = params.get('untagged') === '1';
  const incomingOnly = params.get('incoming') === '1';
  // ?account=<id> filters the chart, the summary and the list to one account or card.
  const accountId = params.get('account');
  const selectedAccount = accounts.data?.accounts.find((a) => a.id === accountId) ?? null;
  // ?group=<id> filters the list to one summary group (its own payments and its subcategories').
  const groupId = params.get('group');
  const groupName = groupId
    ? categories.data?.categories.find((c) => c.id === groupId)?.name
    : undefined;
  // The list is sorted by the API, 50 rows a page as it scrolls. A new sort keeps the rows
  // dimmed until the first page of the new order arrives.
  const [sort, setSort] = useState<Sort | null>(null);
  const view: View = useMemo(
    () => ({
      range: viewRange,
      overviewMonth: viewRange ? overviewMonth : null,
      accountId,
      day,
      untagged: untaggedOnly,
      incoming: incomingOnly,
      group: groupId,
      sort,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- viewRange is compared by value
    [
      viewRange?.from,
      viewRange?.to,
      overviewMonth,
      accountId,
      day,
      untaggedOnly,
      incomingOnly,
      groupId,
      sort,
    ],
  );
  // The summary keeps its numbers while the next range loads (dimmed, then they roll to the new
  // values); the heatmap and the header counts start empty for a new range (a same-size
  // skeleton); the list drops its rows for a new range or day. The overview keeps its data.
  // The header counts ("N payments", "only untagged (N)", "only incoming (N)") all come from one
  // answer: every payment in the range (or the picked day; debits and credits, MOVEMENT
  // included) in the current account scope, and the untagged and incoming parts of it.
  const ledger = useLedgerView(view);
  const { summary, overview, days, counts } = ledger;
  const txns = ledger.transactions;
  const paymentCount = counts.data?.count ?? 0;
  const untaggedCount = counts.data?.untagged ?? 0;
  const incomingCount = counts.data?.incoming ?? 0;
  const latestView = useRef(view);
  useEffect(() => {
    latestView.current = view;
  }, [view]);

  // Warm the chunks the user can open next (the tag sheet), once the page is idle.
  useEffect(() => (ready ? whenIdle(preloadLedgerChunks) : undefined), [ready]);

  // Warm the months the month picker steps to next, once the page is idle.
  const settledKey =
    ready && ledger.keys && !summary.loading && !txns.loading ? ledger.keys.list : null;
  useEffect(() => {
    if (settledKey === null) return;
    const older = monthList.find((m) => m.month < overviewMonth);
    const newer = monthList
      .filter((m) => (rangeMonth === null ? m.month >= overviewMonth : m.month > overviewMonth))
      .at(-1);
    const targets = [older, newer].flatMap((m) => (m ? [m.month] : []));
    return whenIdle(() => {
      for (const m of targets) {
        const r = monthRange(m, today);
        prefetch({ ...view, range: r, overviewMonth: overviewMonthFor(r, today), day: null });
      }
    });
  }, [settledKey, monthList, overviewMonth, rangeMonth, today, view]);

  const currentKeys = ledger.keys ? Object.values(ledger.keys).join('\n') : '';
  const reloadAll = useCallback(() => {
    storeReloadAll(currentKeys ? currentKeys.split('\n') : []);
  }, [currentKeys]);

  /** Filters replace the history entry; a new range pushes one so back/forward step through. */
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

  /** A new range pushes a history entry, so back/forward step through ranges. */
  const selectRange = useCallback(
    (r: DayRange) => {
      // A picked day outside the new range is dropped.
      const dropDay = day !== null && !inRange(day, r);
      updateParams(
        { from: r.from, to: r.to, month: null, ...(dropDay ? { day: null } : {}) },
        true,
      );
    },
    [day, updateParams],
  );

  // An old ?month= link: rewrite it to the equivalent range (replace, so back skips it).
  useEffect(() => {
    if (!params.has('month')) return;
    updateParams(
      fromLegacyMonth ? { month: null, from: range.from, to: range.to } : { month: null },
    );
  }, [params, fromLegacyMonth, range.from, range.to, updateParams]);

  // AI tags land in the background after a sync; refetch quietly once they are in.
  const onAiFinished = useCallback(
    (s: AiTagStatus) => {
      if (s.state === 'completed' && s.result && s.result.tagged > 0) reloadAll();
    },
    [reloadAll],
  );
  const { watch: watchAiTagging } = useAiTagging(onAiFinished, core.ai.data);

  const onSyncFinished = useCallback(
    (s: SyncStatus) => {
      if (s.state === 'completed' && s.result) {
        setOutcome({ kind: 'done', stored: s.result.stored });
        if (!isDemo) watchAiTagging();
        setCelebrating(true);
        if (s.month && s.result.stored > 0) selectRange(monthRange(s.month, todayIst()));
      } else if (s.state === 'failed') {
        setOutcome({ kind: 'failed', error: s.error ?? 'the worker reported no reason.' });
      }
      reloadAll();
    },
    [isDemo, reloadAll, selectRange, watchAiTagging],
  );
  const sync = useSync(onSyncFinished, core.sync.data);

  const busy = sync.running;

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
        description: 'importing your HDFC alerts now.',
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

  // Handlers are stable (useCallback) and the sections memoized, so a change to one figure
  // re-renders only the section that shows it.
  const connectGmail = useCallback(() => {
    if (isDemo) return;
    api<{ url: string }>('/google/connect').then(
      ({ url }) => {
        window.location.assign(url);
      },
      (err: unknown) => {
        toast.error('cannot start the Google connection', { description: errorMessage(err) });
      },
    );
  }, [isDemo]);

  const disconnectGmail = useCallback(async () => {
    try {
      await api('/google', { method: 'DELETE' });
      toast('Gmail disconnected', { description: 'imported payments are kept.' });
      refresh(latestView.current, ['google'], false);
    } catch (err) {
      toast.error('Gmail is still connected', { description: errorMessage(err) });
    }
  }, []);

  const renameAccount = useCallback(async (id: string, nickname: string | null) => {
    await api(`/accounts/${id}`, { method: 'PATCH', body: { nickname } });
    refresh(latestView.current, ['accounts'], false);
  }, []);

  const startSyncJob = sync.start;
  const startSync = useCallback(
    (target: string | null) => {
      setOutcome(null);
      startSyncJob(target).catch((err: unknown) => {
        toast.error('sync did not start', { description: errorMessage(err) });
        if (err instanceof ApiError && err.code === 'needs_reconnect') {
          refresh(latestView.current, ['google'], false);
        }
      });
    },
    [startSyncJob],
  );
  const syncMonth = sync.status?.month ?? null;
  const retrySync = useCallback(() => {
    startSync(syncMonth);
  }, [startSync, syncMonth]);

  const overviewKey = ledger.keys?.overview ?? null;
  const summaryKey = ledger.keys?.summary ?? null;
  const retryOverview = useCallback(() => {
    if (overviewKey) retry([overviewKey]);
  }, [overviewKey]);
  const retrySummary = useCallback(() => {
    if (summaryKey) retry([summaryKey]);
  }, [summaryKey]);
  const retryAccounts = useCallback(() => {
    retry(['accounts']);
  }, []);
  const selectMonth = useCallback(
    (m: string) => {
      selectRange(monthRange(m, today));
    },
    [selectRange, today],
  );
  const selectAccount = useCallback(
    (id: string | null) => {
      // Replace, not push: the scope is a filter. The range stays as it is.
      updateParams({ account: id });
    },
    [updateParams],
  );
  const selectDay = useCallback(
    (d: string) => {
      // A filter: replace, not push. Clicking the picked day again clears it.
      updateParams({ day: d === day ? null : d });
    },
    [day, updateParams],
  );
  const scrollToTransactions = useCallback(() => {
    document
      .getElementById('transactions')
      ?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  }, [reduced]);
  const filterGroup = useCallback(
    (id: string) => {
      updateParams({ group: groupId === id ? null : id });
      if (groupId !== id) scrollToTransactions();
    },
    [groupId, updateParams, scrollToTransactions],
  );
  const showUntagged = useCallback(() => {
    updateParams({ untagged: '1' });
    scrollToTransactions();
  }, [updateParams, scrollToTransactions]);
  // The range as a value: a new object only when the days change.
  const shownRange = useMemo(() => ({ from: range.from, to: range.to }), [range.from, range.to]);
  const accountsData = accounts.data?.accounts ?? null;
  const accountsBlock = useMemo(
    () =>
      accounts.error ? (
        <InlineError
          message={`your accounts did not load: ${accounts.error}`}
          onRetry={retryAccounts}
        />
      ) : (
        <AccountsBlock
          accounts={accountsData}
          selectedId={accountId}
          onSelect={selectAccount}
          onRename={renameAccount}
        />
      ),
    [accounts.error, accountsData, accountId, retryAccounts, selectAccount, renameAccount],
  );
  // The table as it shows now, for the export button (the aside only renders once the range is
  // known, so `shownRange` is the range the list uses).
  const exportView = useMemo(() => ({ ...view, range: shownRange }), [view, shownRange]);
  const summaryAside = useMemo(
    () => (
      <div className="flex items-center gap-2">
        <MonthPicker
          months={monthList}
          value={rangeMonth}
          anchor={overviewMonth}
          onChange={selectMonth}
        />
        <RangePicker
          value={shownRange}
          today={today}
          firstDate={firstDate}
          onChange={selectRange}
        />
        <ExportButton view={exportView} />
      </div>
    ),
    [
      monthList,
      rangeMonth,
      overviewMonth,
      selectMonth,
      shownRange,
      today,
      firstDate,
      selectRange,
      exportView,
    ],
  );
  const heatmap = useMemo(
    () => (
      <SpendHeatmap range={shownRange} data={days.data} selectedDay={day} onSelectDay={selectDay} />
    ),
    [shownRange, days.data, day, selectDay],
  );

  const createCategory = useCallback(async (input: NewCategoryInput): Promise<CategoryNode> => {
    const { category } = await api<{ category: CategoryNode }>('/categories', {
      method: 'POST',
      body: input,
    });
    refresh(latestView.current, ['categories'], false);
    return category;
  }, []);

  const { tag: tagRows } = useTagging(latestView);
  const listItems = useRef<Transaction[]>([]);
  useEffect(() => {
    listItems.current = txns.items ?? [];
  });

  // Stable, so the memoized list does not re-render when unrelated figures change.
  const tag = useCallback(
    (
      t: Transaction,
      category: CategoryRef | null,
      options: { note?: string | null; applyToVendor?: boolean } = {},
    ) => {
      // The rows change at once (the wash plays now); the figures refresh from the API.
      const changed = tagRows(t, category, options, listItems.current);
      setWash((w) => ({ ids: changed, n: w.n + 1 }));
    },
    [tagRows],
  );

  const connected = google.data?.connected === true && google.data.status === 'ACTIVE';
  // The stage never shows when Gmail needs reconnecting: the banner carries that.
  const needsReconnect = google.data?.status === 'NEEDS_RECONNECT';
  const stageOpen = !needsReconnect && (busy || outcome !== null);
  const quipStats = useApi<QuipStats>(
    stageOpen ? `/stats/quips?month=${sync.status?.month ?? range.to.slice(0, 7)}` : null,
  );

  return (
    <div className="min-h-dvh">
      <NoIndex />
      <header className="border-hairline bg-background/95 supports-[backdrop-filter]:bg-background/85 sticky top-0 z-20 border-b backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-8">
          <Wordmark />
          <div className="ml-auto flex items-center gap-1.5">
            <SyncButton
              status={sync.status}
              running={busy}
              succeeded={outcome?.kind === 'done'}
              disabled={!isDemo && !connected}
              onSync={startSync}
            />
            <ThemeToggle />
            <ProfilePanel
              google={google.data}
              syncing={sync.running}
              celebrating={celebrating}
              failed={outcome?.kind === 'failed'}
              onConnect={connectGmail}
              onDisconnect={disconnectGmail}
            />
          </div>
        </div>
      </header>

      {isDemo && <DemoBanner />}

      {/* A broken connection is never silent: this banner plus the dot on the avatar. */}
      {needsReconnect && !isDemo && (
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
          onRetry={retrySync}
        />

        {months.error ? (
          <InlineError message={`your ledger did not load: ${months.error}`} onRetry={reloadAll} />
        ) : !months.data ? (
          <div className="space-y-14" role="status" aria-label="loading your ledger">
            <SummarySkeleton />
            <TransactionsSkeleton />
          </div>
        ) : monthList.length === 0 ? (
          <EmptyLedger
            google={google.data}
            syncing={sync.running}
            demo={isDemo}
            onConnect={connectGmail}
          />
        ) : (
          <>
            <OverviewSection
              month={overviewMonth}
              overview={overview.data}
              error={overview.error}
              onRetry={retryOverview}
              onSelect={selectMonth}
            >
              {accountsBlock}
            </OverviewSection>

            <SummarySection
              phrase={phrase}
              summary={summary.data}
              aside={summaryAside}
              heatmap={heatmap}
              account={selectedAccount}
              loading={summary.loading}
              error={summary.error}
              onRetry={retrySummary}
              activeGroupId={groupId}
              onFilterGroup={filterGroup}
              onShowUntagged={showUntagged}
            />

            <section
              id="transactions"
              aria-labelledby="transactions-heading"
              // Clears the sticky navbar when the summary's Untagged row scrolls here.
              className="scroll-mt-20 space-y-2"
            >
              <SectionLabel
                index="03"
                id="transactions-heading"
                aside={
                  <div className="flex flex-wrap items-center gap-3">
                    {selectedAccount && (
                      <span className="border-hairline inline-flex h-6 items-center gap-1.5 rounded-full border pr-0.5 pl-1 font-mono text-[11px]">
                        <BankMark bank={selectedAccount.bank} size={16} />
                        <span className="max-w-32 truncate">{accountLabel(selectedAccount)}</span>
                        <span className="tabular-nums">{maskLast4(selectedAccount.last4)}</span>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          className="size-5"
                          aria-label="show all accounts and cards"
                          onClick={() => {
                            updateParams({ account: null });
                          }}
                        >
                          <X strokeWidth={1.5} />
                        </Button>
                      </span>
                    )}
                    {day && (
                      <span className="border-hairline inline-flex h-6 items-center gap-1.5 rounded-full border pr-0.5 pl-2.5 font-mono text-[11px] tabular-nums">
                        {formatDayShort(day, today)}
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          className="size-5"
                          aria-label="show the whole range"
                          onClick={() => {
                            updateParams({ day: null });
                          }}
                        >
                          <X strokeWidth={1.5} />
                        </Button>
                      </span>
                    )}
                    {groupId && (
                      <span className="border-hairline inline-flex h-6 items-center gap-1.5 rounded-full border pr-0.5 pl-2.5 font-mono text-[11px]">
                        <span className="max-w-40 truncate">{groupName ?? 'group'}</span>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          className="size-5"
                          aria-label="show all categories"
                          onClick={() => {
                            updateParams({ group: null });
                          }}
                        >
                          <X strokeWidth={1.5} />
                        </Button>
                      </span>
                    )}
                    {counts.data && !groupId && (
                      <span className="label-mono whitespace-nowrap tabular-nums">
                        {plural(paymentCount, 'payment')}
                      </span>
                    )}
                    {/* Neutral at rest; sage only while the filter is on. Hidden when nothing is
                        untagged (kept while on, so the filter can always be turned off). */}
                    {(incomingCount > 0 || incomingOnly) && (
                      <Button
                        variant={incomingOnly ? 'default' : 'outline'}
                        size="xs"
                        className="px-3"
                        aria-pressed={incomingOnly}
                        onClick={() => {
                          updateParams({ incoming: incomingOnly ? null : '1' });
                        }}
                      >
                        incoming{' '}
                        <span
                          className={cn('tabular-nums', !incomingOnly && 'text-muted-foreground')}
                        >
                          ({incomingCount})
                        </span>
                      </Button>
                    )}
                    {(untaggedCount > 0 || untaggedOnly) && (
                      <Button
                        variant={untaggedOnly ? 'default' : 'outline'}
                        size="xs"
                        className="px-3"
                        aria-pressed={untaggedOnly}
                        onClick={() => {
                          updateParams({ untagged: untaggedOnly ? null : '1' });
                        }}
                      >
                        untagged{' '}
                        <span
                          className={cn('tabular-nums', !untaggedOnly && 'text-muted-foreground')}
                        >
                          ({untaggedCount})
                        </span>
                      </Button>
                    )}
                  </div>
                }
              >
                transactions
              </SectionLabel>

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={listKey}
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
                      message={`payments ${listPhrase} did not load: ${txns.error}`}
                      onRetry={() => {
                        if (ledger.keys) retry([ledger.keys.list]);
                      }}
                    />
                  ) : !txns.items ? (
                    <TransactionsSkeleton />
                  ) : txns.items.length === 0 ? (
                    <div className="space-y-3 py-10">
                      {untaggedOnly ? (
                        <>
                          <p className="type-subheading text-3xl">
                            everything {listPhrase} is tagged.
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
                      ) : groupId ? (
                        <>
                          <p className="type-subheading text-3xl">
                            nothing in {groupName ?? 'that group'} {listPhrase}.
                          </p>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              updateParams({ group: null });
                            }}
                          >
                            show all payments
                          </Button>
                        </>
                      ) : (
                        <>
                          <p className="type-subheading text-3xl">no payments {listPhrase}.</p>
                          <p className="text-muted-foreground text-sm">
                            pick another range, or rescan a month from the sync menu.
                          </p>
                        </>
                      )}
                    </div>
                  ) : (
                    <>
                      <TransactionList
                        transactions={txns.items}
                        catalog={catalog}
                        dimmed={txns.loading}
                        sort={sort}
                        onSort={setSort}
                        hasMore={txns.hasMore}
                        loadingMore={txns.loadingMore}
                        moreError={txns.moreError}
                        onLoadMore={txns.loadMore}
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
  demo,
  onConnect,
}: {
  google: GoogleStatus | null;
  syncing: boolean;
  demo: boolean;
  onConnect: () => void;
}) {
  if (!google) return null;

  if (demo) {
    return (
      <section className="max-w-xl space-y-4 py-10">
        <h1 className="type-heading text-5xl">The sample ledger is not ready yet.</h1>
        <p className="text-muted-foreground">refresh in a moment.</p>
      </section>
    );
  }

  if (!google.connected) {
    return (
      <section className="max-w-xl space-y-6 py-10" aria-labelledby="empty-heading">
        <h1 id="empty-heading" className="type-heading text-5xl sm:text-6xl">
          Connect Gmail to start your ledger.
        </h1>
        <p className="text-muted-foreground">
          Haven reads HDFC Bank UPI alert emails with read-only access and turns each one into a
          payment you can tag. it never sends, deletes or changes anything in your mailbox.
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
          Google no longer accepts Haven's access to {google.googleEmail}. reconnect to resume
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
          progress shows in the panel above. this page updates on its own.
        </p>
      </section>
    );
  }

  return (
    <section className="max-w-xl space-y-4 py-10">
      <h1 className="type-heading text-5xl">No payments imported yet.</h1>
      <p className="text-muted-foreground">
        Haven looks for UPI debit alerts from alerts@hdfcbank.bank.in and alerts@hdfcbank.net in{' '}
        {google.googleEmail}. press sync to check for new mail, or pick a month from the sync menu
        to rescan it.
      </p>
    </section>
  );
}
