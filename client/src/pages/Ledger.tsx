import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AccountMenu } from '@/components/AccountMenu';
import { Wordmark } from '@/components/Wordmark';
import { ConnectionLine } from '@/components/ConnectionLine';
import { Dot } from '@/components/Dot';
import { MonthPicker } from '@/components/MonthPicker';
import { SectionLabel } from '@/components/SectionLabel';
import { InlineError, SummarySection } from '@/components/SummarySection';
import { SyncButton } from '@/components/SyncButton';
import { ThemeToggle } from '@/components/ThemeToggle';
import { TransactionList } from '@/components/TransactionList';
import { Button } from '@/components/ui/button';
import { useApi } from '@/hooks/useApi';
import { useSync } from '@/hooks/useSync';
import { ApiError, api, errorMessage } from '@/lib/api';
import { formatMonth, plural } from '@/lib/format';
import type { GoogleStatus, MonthInfo, Summary, SyncStatus, Transaction } from '@/lib/types';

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

  const months = useApi<{ months: MonthInfo[] }>('/months', metaVersion);
  const google = useApi<GoogleStatus>('/google/status', metaVersion);
  const categories = useApi<{ categories: string[] }>('/categories', metaVersion);

  const monthList = months.data?.months ?? [];
  const month = params.get('month') ?? monthList[0]?.month ?? null;
  const untaggedOnly = params.get('untagged') === '1';
  const untaggedCount = monthList.find((m) => m.month === month)?.untagged ?? 0;

  const summary = useApi<Summary>(month ? `/summary?month=${month}` : null, metaVersion);
  const txns = useApi<{ transactions: Transaction[] }>(
    month ? `/transactions?month=${month}${untaggedOnly ? '&untagged=1' : ''}` : null,
    txnVersion,
  );

  const reloadAll = useCallback(() => {
    setMetaVersion((v) => v + 1);
    setTxnVersion((v) => v + 1);
  }, []);

  const updateParams = useCallback(
    (changes: Record<string, string | null>) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(changes)) {
            if (v === null) next.delete(k);
            else next.set(k, v);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const onSyncFinished = useCallback(
    (s: SyncStatus) => {
      const what = s.month ? formatMonth(s.month) : 'new emails';
      if (s.state === 'completed' && s.result) {
        const { stored, unparsed, skipped } = s.result;
        toast.success(`Synced ${what}`, {
          description: `${stored} new · ${unparsed} unrecognised · ${skipped} already imported`,
        });
        if (s.month && stored > 0) updateParams({ month: s.month });
      } else if (s.state === 'failed') {
        toast.error(`Sync of ${what} failed`, {
          description: s.error ?? 'The worker reported no reason.',
        });
      }
      reloadAll();
    },
    [reloadAll, updateParams],
  );
  const sync = useSync(onSyncFinished);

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
    sync.start(target).catch((err: unknown) => {
      toast.error('Sync did not start', { description: errorMessage(err) });
      if (err instanceof ApiError && err.code === 'needs_reconnect') setMetaVersion((v) => v + 1);
    });
  }

  function tag(t: Transaction, category: string) {
    // Optimistic: mirror the server rule locally so the keyboard flow never waits.
    txns.setData((d) =>
      d
        ? {
            transactions: d.transactions.map((x) => {
              if (x.id === t.id) {
                return {
                  ...x,
                  category: category || null,
                  taggedBy: category ? ('USER' as const) : null,
                };
              }
              if (category && x.merchantKey === t.merchantKey && x.taggedBy !== 'USER') {
                return { ...x, category, taggedBy: 'RULE' as const };
              }
              return x;
            }),
          }
        : d,
    );
    api<{ updatedOthers: number }>(`/transactions/${t.id}`, {
      method: 'PATCH',
      body: { category },
    }).then(
      ({ updatedOthers }) => {
        toast(
          category
            ? `Tagged ${t.merchant} as ${category}${updatedOthers > 0 ? `, and ${plural(updatedOthers, 'other payment')}` : ''}`
            : `Cleared the category for ${t.merchant}`,
        );
        // Rows stay in place (even with "only untagged" on) until the month or filter changes.
        setMetaVersion((v) => v + 1);
      },
      (err: unknown) => {
        toast.error(`${t.merchant} was not tagged`, { description: errorMessage(err) });
        setTxnVersion((v) => v + 1);
      },
    );
  }

  const connected = google.data?.connected === true && google.data.status === 'ACTIVE';

  return (
    <div className="min-h-dvh">
      <header className="border-hairline bg-background/95 supports-[backdrop-filter]:bg-background/85 sticky top-0 z-20 border-b backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-8">
          <Wordmark />
          <div className="order-3 flex w-full items-center justify-between gap-3 md:order-none md:w-auto md:flex-1 md:justify-center">
            {month && (
              <>
                <MonthPicker
                  months={monthList}
                  value={month}
                  onChange={(m) => {
                    updateParams({ month: m });
                  }}
                />
                <Button
                  variant={untaggedOnly ? 'default' : 'outline'}
                  size="sm"
                  aria-pressed={untaggedOnly}
                  onClick={() => {
                    updateParams({ untagged: untaggedOnly ? null : '1' });
                  }}
                >
                  {!untaggedOnly && untaggedCount > 0 && <Dot tone="accent" />}
                  only untagged <span className="tabular-nums">({untaggedCount})</span>
                </Button>
              </>
            )}
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <SyncButton
              status={sync.status}
              running={sync.running}
              disabled={!connected}
              onSync={startSync}
            />
            <ThemeToggle />
            <AccountMenu />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-14 px-4 pt-5 pb-24 sm:px-8">
        {/* With no payments yet, the empty state below carries the connect/reconnect call to action. */}
        {(month !== null || connected) && (
          <ConnectionLine
            status={google.data}
            onConnect={connectGmail}
            onDisconnect={disconnectGmail}
          />
        )}

        {months.error ? (
          <InlineError message={`Your ledger did not load: ${months.error}`} onRetry={reloadAll} />
        ) : !months.data ? (
          <p className="label-mono" role="status">
            loading your ledger…
          </p>
        ) : !month ? (
          <EmptyLedger
            google={google.data}
            syncing={sync.running}
            progress={sync.status?.progress ?? 0}
            onConnect={connectGmail}
          />
        ) : (
          <>
            <SummarySection
              month={month}
              summary={summary.data}
              loading={summary.loading}
              error={summary.error}
              onRetry={() => {
                setMetaVersion((v) => v + 1);
              }}
            />

            <section aria-labelledby="transactions-heading" className="space-y-2">
              <SectionLabel
                index="02"
                id="transactions-heading"
                aside={
                  txns.data && (
                    <span className="label-mono tabular-nums">
                      {plural(
                        txns.data.transactions.length,
                        untaggedOnly ? 'untagged payment' : 'payment',
                      )}
                    </span>
                  )
                }
              >
                transactions
              </SectionLabel>

              {txns.error ? (
                <InlineError
                  message={`Payments for ${formatMonth(month)} did not load: ${txns.error}`}
                  onRetry={() => {
                    setTxnVersion((v) => v + 1);
                  }}
                />
              ) : !txns.data ? (
                <ul aria-busy="true" aria-label="Loading payments">
                  {Array.from({ length: 6 }, (_, i) => (
                    <li key={i} className="border-hairline flex items-center gap-4 border-b py-4">
                      <span className="bg-muted h-3 w-12 animate-pulse rounded" />
                      <span className="bg-muted h-3 flex-1 animate-pulse rounded" />
                      <span className="bg-muted h-3 w-16 animate-pulse rounded" />
                    </li>
                  ))}
                </ul>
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
                      <p className="type-subheading text-3xl">No payments in {formatMonth(month)}.</p>
                      <p className="text-muted-foreground text-sm">
                        Pick another month above, or rescan this one from the sync menu.
                      </p>
                    </>
                  )}
                </div>
              ) : (
                <>
                  <TransactionList
                    transactions={txns.data.transactions}
                    categories={categories.data?.categories ?? []}
                    dimmed={txns.loading}
                    onTag={tag}
                  />
                  <p className="label-mono hidden pt-4 md:block">
                    tab or ↑ ↓ to move · start typing to tag · enter to save and go to the next row
                  </p>
                </>
              )}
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
  progress,
  onConnect,
}: {
  google: GoogleStatus | null;
  syncing: boolean;
  progress: number;
  onConnect: () => void;
}) {
  if (!google) return null;

  if (!google.connected) {
    return (
      <section className="max-w-xl space-y-6 py-10" aria-labelledby="empty-heading">
        <h1
          id="empty-heading"
          className="type-heading text-5xl sm:text-6xl"
        >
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
        <h1 className="type-heading text-5xl">
          Reconnect Gmail to import.
        </h1>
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
        <h1 className="type-heading text-5xl">
          Importing your alerts…
        </h1>
        <p className="text-muted-foreground font-mono text-xs tabular-nums">
          {progress}% · this page updates on its own
        </p>
        <div className="bg-hairline h-px w-full">
          <div className="bg-brand h-px transition-[width]" style={{ width: `${progress}%` }} />
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-xl space-y-4 py-10">
      <h1 className="type-heading text-5xl">
        No payments imported yet.
      </h1>
      <p className="text-muted-foreground">
        Haven looks for UPI debit alerts from alerts@hdfcbank.bank.in and alerts@hdfcbank.net in{' '}
        {google.googleEmail}. Press sync to check for new mail, or pick a month from the sync menu
        to rescan it.
      </p>
    </section>
  );
}
