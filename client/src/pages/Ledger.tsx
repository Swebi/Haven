import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AccountsBlock } from '@/components/AccountsBlock';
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
import type { NewCategoryInput } from '@/components/CreateCategoryForm';
import { Button } from '@/components/ui/button';
import { useAiTagging } from '@/hooks/useAiTagging';
import { useApi } from '@/hooks/useApi';
import { usePagedApi } from '@/hooks/usePagedApi';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSync } from '@/hooks/useSync';
import { ApiError, api, errorMessage } from '@/lib/api';
import { accountLabel, maskLast4 } from '@/lib/banks';
import { buildCatalog } from '@/lib/categories';
import { cn } from '@/lib/utils';
import { formatDayShort, inRange, isDay, todayIst, type DayRange } from '@/lib/day';
import { formatVendor, plural } from '@/lib/format';
import { defaultRange, isMonthRange, monthRange, rangePhrase, resolveRange } from '@/lib/range';
import { DURATION, EASE_OUT } from '@/lib/motion';
import { X } from 'lucide-react';
import type {
  AiTagStatus,
  Account,
  CategoriesResponse,
  CategoryNode,
  CategoryRef,
  Counts,
  DaysResponse,
  GoogleStatus,
  MonthsResponse,
  Overview,
  QuipStats,
  Summary,
  SyncStatus,
  Transaction,
} from '@/lib/types';

/** One page of GET /transactions. */
function readTransactionsPage(body: unknown) {
  const page = body as { transactions: Transaction[]; nextCursor: string | null };
  return { items: page.transactions, nextCursor: page.nextCursor };
}

const GOOGLE_REDIRECT_MESSAGES: Record<string, string> = {
  denied: 'Gmail was not connected because access was declined on the Google screen.',
  invalid_state: 'that Google sign-in link expired. press connect gmail to start again.',
  no_refresh_token:
    'Google did not grant offline access. remove Haven under Google Account → Security → Third-party access, then connect again.',
  missing_scope:
    'Haven needs permission to read Gmail. tick the Gmail box on the Google screen and connect again.',
  exchange_failed: 'Google sign-in could not be completed. press connect gmail to try again.',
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

  const months = useApi<MonthsResponse>('/months', metaVersion);
  const google = useApi<GoogleStatus>('/google/status', metaVersion);
  const categories = useApi<CategoriesResponse>('/categories', metaVersion);
  const accounts = useApi<{ accounts: Account[] }>('/accounts', metaVersion);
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
  const { range, fromLegacyMonth } = resolveRange(params, today, fallback);
  const rangeQuery = `from=${range.from}&to=${range.to}`;
  // ?day=YYYY-MM-DD (a heatmap click) narrows the transactions, and their counts, to one day
  // of the range. It never touches the hero or the category rows. A day outside the range is
  // ignored (and dropped when the range changes).
  const dayParam = params.get('day');
  const day = isDay(dayParam) && inRange(dayParam, range) ? dayParam : null;
  const dayQuery = day ? `&day=${day}` : '';
  const phrase = rangePhrase(range, today, firstDate);
  // What the transactions show: the day when one is picked, else the range.
  const listPhrase = day ? rangePhrase({ from: day, to: day }, today, firstDate) : phrase;
  // The default depends on which months have payments, so nothing loads before they do.
  const ready = months.data !== null;
  // The overview keeps its six-month window. Its month (the chart highlight and the stat row)
  // follows the range: the range's month when it is exactly one calendar month, else the month
  // the range ends in. Clicking a month's bars selects that whole month as the range.
  const rangeMonth = isMonthRange(range, today) ? range.from.slice(0, 7) : null;
  const overviewMonth = rangeMonth ?? range.to.slice(0, 7);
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
  const groupQuery = groupId ? `&group=${encodeURIComponent(groupId)}` : '';
  const accountQuery = accountId ? `&accountId=${encodeURIComponent(accountId)}` : '';
  // The header counts ("N payments", "only untagged (N)", "only incoming (N)") all come from
  // this one /counts answer: every payment in the range (or the picked day; debits and credits,
  // MOVEMENT included) in the current account scope, and the untagged and incoming parts of it.
  // One universe, so they can never disagree with each other or with the unfiltered list.
  const counts = useApi<Counts>(
    ready ? `/counts?${rangeQuery}${dayQuery}${accountQuery}` : null,
    metaVersion,
  );
  const paymentCount = counts.data?.count ?? 0;
  const untaggedCount = counts.data?.untagged ?? 0;
  const incomingCount = counts.data?.incoming ?? 0;

  // The summary keeps its numbers while the next range loads (dimmed, then they roll to the
  // new values). The list drops its rows when the range changes, so a skeleton shows instead
  // of another range's payments.
  const summary = useApi<Summary>(
    ready ? `/summary?${rangeQuery}${accountQuery}` : null,
    metaVersion,
    'summary',
  );
  // The overview refetches silently (after every tag and every sync): it keeps its data, so
  // nothing blanks, and the chart only changes when the numbers do.
  const overview = useApi<Overview>(
    `/overview?month=${overviewMonth}${accountQuery}`,
    metaVersion,
    'overview',
  );
  // The heatmap drops its cells when the range changes (a same-size skeleton shows), and
  // refetches silently after tags and syncs.
  const days = useApi<DaysResponse>(
    ready ? `/days?${rangeQuery}${accountQuery}` : null,
    metaVersion,
    `days?${rangeQuery}${accountQuery}`,
  );
  const listKey = `${rangeQuery}${dayQuery}`;
  // The list loads 50 rows at a time as it scrolls (usePagedApi), sorted by the API. A new
  // sort keeps the rows dimmed until the first page of the new order arrives.
  const [sort, setSort] = useState<Sort | null>(null);
  const sortQuery = sort ? `&sort=${sort.key}&dir=${sort.dir}` : '';
  const txns = usePagedApi<Transaction>(
    ready
      ? `/transactions?${rangeQuery}${dayQuery}${untaggedOnly ? '&untagged=1' : ''}${incomingOnly ? '&incoming=1' : ''}${accountQuery}${groupQuery}${sortQuery}`
      : null,
    txnVersion,
    listKey,
    readTransactionsPage,
  );

  const reloadAll = useCallback(() => {
    setMetaVersion((v) => v + 1);
    setTxnVersion((v) => v + 1);
  }, []);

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
  const { watch: watchAiTagging } = useAiTagging(onAiFinished);

  const onSyncFinished = useCallback(
    (s: SyncStatus) => {
      if (s.state === 'completed' && s.result) {
        setOutcome({ kind: 'done', stored: s.result.stored });
        watchAiTagging();
        setCelebrating(true);
        if (s.month && s.result.stored > 0) selectRange(monthRange(s.month, todayIst()));
      } else if (s.state === 'failed') {
        setOutcome({ kind: 'failed', error: s.error ?? 'the worker reported no reason.' });
      }
      reloadAll();
    },
    [reloadAll, selectRange, watchAiTagging],
  );
  const sync = useSync(onSyncFinished);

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

  function connectGmail() {
    api<{ url: string }>('/google/connect').then(
      ({ url }) => {
        window.location.assign(url);
      },
      (err: unknown) => {
        toast.error('cannot start the Google connection', { description: errorMessage(err) });
      },
    );
  }

  async function disconnectGmail() {
    try {
      await api('/google', { method: 'DELETE' });
      toast('Gmail disconnected', { description: 'imported payments are kept.' });
      setMetaVersion((v) => v + 1);
    } catch (err) {
      toast.error('Gmail is still connected', { description: errorMessage(err) });
    }
  }

  async function renameAccount(id: string, nickname: string | null) {
    await api(`/accounts/${id}`, { method: 'PATCH', body: { nickname } });
    setMetaVersion((v) => v + 1);
  }

  function startSync(target: string | null) {
    setOutcome(null);
    sync.start(target).catch((err: unknown) => {
      toast.error('sync did not start', { description: errorMessage(err) });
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
    for (const x of txns.items ?? []) {
      if (x.id === t.id || rulesApply(x)) changed.add(x.id);
    }
    setWash((w) => ({ ids: changed, n: w.n + 1 }));
    txns.setItems((items) =>
      items
        ? items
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
            .filter((x) => !(untaggedOnly && x.categoryId !== null))
            // With a group filter on, a row moved to another group leaves the list.
            .filter(
              (x) =>
                !(groupId && x.category && (x.category.group?.id ?? x.category.id) !== groupId),
            )
        : items,
    );
    api<{ updatedOthers: number }>(`/transactions/${t.id}`, {
      method: 'PATCH',
      body: { categoryId: category?.id ?? null, applyToVendor, ...noteChange },
    }).then(
      ({ updatedOthers }) => {
        toast(
          category
            ? `tagged ${formatVendor(t.merchant)} as ${category.name}${updatedOthers > 0 ? `, and ${plural(updatedOthers, 'other payment')}` : ''}`
            : `cleared the category for ${formatVendor(t.merchant)}`,
        );
        setMetaVersion((v) => v + 1);
      },
      (err: unknown) => {
        toast.error(`${formatVendor(t.merchant)} was not tagged`, {
          description: errorMessage(err),
        });
        setTxnVersion((v) => v + 1);
      },
    );
  }

  const connected = google.data?.connected === true && google.data.status === 'ACTIVE';
  // The stage never shows when Gmail needs reconnecting: the banner carries that.
  const needsReconnect = google.data?.status === 'NEEDS_RECONNECT';
  const stageOpen = !needsReconnect && (busy || outcome !== null);
  const quipStats = useApi<QuipStats>(
    stageOpen ? `/stats/quips?month=${sync.status?.month ?? range.to.slice(0, 7)}` : null,
  );

  return (
    <div className="min-h-dvh">
      <header className="border-hairline bg-background/95 supports-[backdrop-filter]:bg-background/85 sticky top-0 z-20 border-b backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-8">
          <Wordmark />
          <div className="ml-auto flex items-center gap-1.5">
            <SyncButton
              status={sync.status}
              running={busy}
              succeeded={outcome?.kind === 'done'}
              disabled={!connected}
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
          <InlineError message={`your ledger did not load: ${months.error}`} onRetry={reloadAll} />
        ) : !months.data ? (
          <div className="space-y-14" role="status" aria-label="loading your ledger">
            <SummarySkeleton />
            <TransactionsSkeleton />
          </div>
        ) : monthList.length === 0 ? (
          <EmptyLedger google={google.data} syncing={sync.running} onConnect={connectGmail} />
        ) : (
          <>
            <OverviewSection
              month={overviewMonth}
              overview={overview.data}
              error={overview.error}
              onRetry={() => {
                setMetaVersion((v) => v + 1);
              }}
              onSelect={(m) => {
                selectRange(monthRange(m, today));
              }}
            >
              {accounts.error ? (
                <InlineError
                  message={`your accounts did not load: ${accounts.error}`}
                  onRetry={() => {
                    setMetaVersion((v) => v + 1);
                  }}
                />
              ) : (
                <AccountsBlock
                  accounts={accounts.data?.accounts ?? null}
                  selectedId={accountId}
                  onSelect={(id) => {
                    // Replace, not push: the scope is a filter. The range stays as it is.
                    updateParams({ account: id });
                  }}
                  onRename={renameAccount}
                />
              )}
            </OverviewSection>

            <SummarySection
              phrase={phrase}
              summary={summary.data}
              aside={
                <div className="flex items-center gap-2">
                  <MonthPicker
                    months={monthList}
                    value={rangeMonth}
                    anchor={overviewMonth}
                    onChange={(m) => {
                      selectRange(monthRange(m, today));
                    }}
                  />
                  <RangePicker
                    value={range}
                    today={today}
                    firstDate={firstDate}
                    onChange={selectRange}
                  />
                </div>
              }
              heatmap={
                <SpendHeatmap
                  range={range}
                  data={days.data}
                  selectedDay={day}
                  onSelectDay={(d) => {
                    // A filter: replace, not push. Clicking the picked day again clears it.
                    updateParams({ day: d === day ? null : d });
                  }}
                />
              }
              account={selectedAccount}
              loading={summary.loading}
              error={summary.error}
              onRetry={() => {
                setMetaVersion((v) => v + 1);
              }}
              activeGroupId={groupId}
              onFilterGroup={(id) => {
                updateParams({ group: groupId === id ? null : id });
                if (groupId !== id) {
                  document
                    .getElementById('transactions')
                    ?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
                }
              }}
              onShowUntagged={() => {
                updateParams({ untagged: '1' });
                document
                  .getElementById('transactions')
                  ?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
              }}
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
                        setTxnVersion((v) => v + 1);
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
