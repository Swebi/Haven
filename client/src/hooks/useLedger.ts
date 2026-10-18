import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { DayRange } from '@/lib/day';
import {
  CORE_PARTS,
  ensure,
  errorOf,
  getVersion,
  keys,
  loadMore,
  moreState,
  read,
  subscribe,
  viewKeys,
  type CoreData,
  type CorePart,
  type ListPage,
  type View,
} from '@/lib/ledgerStore';
import type { Counts, DaysResponse, Overview, Summary } from '@/lib/types';

/** Re-renders on every store change (the store is small; reads are map lookups). */
function useStoreVersion() {
  return useSyncExternalStore(subscribe, getVersion, getVersion);
}

export interface Figure<T> {
  data: T | null;
  /** The figure for the current key is not in yet (or is being reloaded after a reloadAll). */
  loading: boolean;
  error: string | null;
}

function figure<T>(key: string | null, fallbackKey: string | null = null): Figure<T> {
  if (key === null) return { data: null, loading: false, error: null };
  const e = read<T>(key);
  const fallback = !e && fallbackKey ? read<T>(fallbackKey) : undefined;
  return {
    data: e?.data ?? fallback?.data ?? null,
    loading: !e || e.hard,
    error: errorOf(key),
  };
}

/** Months, Gmail status, categories, accounts and the sync and ai-tagging jobs. */
export function useCore(): { [P in CorePart]: Figure<CoreData[P]> } {
  useStoreVersion();
  const out = {} as { [P in CorePart]: Figure<CoreData[P]> };
  for (const p of CORE_PARTS) (out as Record<string, unknown>)[p] = figure(keys.core(p));
  return out;
}

/**
 * The figures and the list for one view, loaded with at most one request, and how each one
 * behaved before: the summary and the overview keep the last figures they showed while the next
 * ones load (the summary dims); the heatmap and the header counts start empty for a new range,
 * day or account; the list keeps its rows while only a filter or the sort changes, and starts
 * empty for a new range or day.
 */
export function useLedgerView(view: View) {
  const version = useStoreVersion();
  const ready = view.range !== null && view.overviewMonth !== null;
  const k = ready ? viewKeys(view as View & { range: DayRange; overviewMonth: string }) : null;
  const listScope = view.range ? `${view.range.from}|${view.range.to}|${view.day ?? ''}` : null;
  const signature = JSON.stringify(view);

  useEffect(() => {
    ensure(JSON.parse(signature) as View);
  }, [signature, version]);

  // What was on screen last, so a figure can stay while the next one loads.
  const [shown, setShown] = useState<{
    summary: string | null;
    overview: string | null;
    list: { key: string; scope: string } | null;
  }>({
    summary: null,
    overview: null,
    list: null,
  });
  if (k) {
    const next = { ...shown };
    if (read(k.summary) && shown.summary !== k.summary) next.summary = k.summary;
    if (read(k.overview) && shown.overview !== k.overview) next.overview = k.overview;
    if (read(k.list) && shown.list?.key !== k.list && listScope)
      next.list = { key: k.list, scope: listScope };
    if (
      next.summary !== shown.summary ||
      next.overview !== shown.overview ||
      next.list !== shown.list
    ) {
      setShown(next);
    }
  }

  const summary = figure<Summary>(k?.summary ?? null, shown.summary);
  const overview = figure<Overview>(k?.overview ?? null, shown.overview);
  const days = figure<DaysResponse>(k?.days ?? null);
  const counts = figure<Counts>(k?.counts ?? null);
  const list = figure<ListPage>(
    k?.list ?? null,
    shown.list && shown.list.scope === listScope ? shown.list.key : null,
  );
  const listKey = k?.list ?? null;
  const settled = listKey !== null && !list.loading;
  const more = listKey ? moreState(listKey) : { loading: false, error: null };
  const loadNext = useCallback(() => {
    if (listKey) loadMore(listKey);
  }, [listKey]);

  return {
    keys: k,
    summary,
    overview,
    days,
    counts,
    transactions: {
      items: list.data?.transactions ?? null,
      error: list.error,
      loading: listKey !== null && list.loading,
      hasMore: settled && (list.data?.nextCursor ?? null) !== null,
      loadingMore: more.loading,
      moreError: more.error,
      loadMore: loadNext,
    },
  };
}
