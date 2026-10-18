import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '@/lib/api';

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

interface State<T> {
  /** `${path}#${version}` of the first page these items started from. */
  key: string | null;
  scope: string | null;
  items: T[] | null;
  nextCursor: string | null;
  error: string | null;
  loadingMore: boolean;
  moreError: string | null;
}

/**
 * A cursor-paginated GET (plain fetch, like useApi). `path` is the list without a cursor; pages
 * are appended as `loadMore` is called (the list calls it when its end scrolls into view).
 * A new path or version starts again from the first page. Like useApi, items are kept while the
 * first page reloads only within one `scope`; a new scope (a new range) drops them, so a
 * skeleton shows instead of another range's rows.
 */
export function usePagedApi<T extends { id: string }>(
  path: string | null,
  version: number,
  scope: string | null,
  read: (body: unknown) => Page<T>,
) {
  const key = path === null ? null : `${path}#${String(version)}`;
  const [state, setState] = useState<State<T>>({
    key: null,
    scope: null,
    items: null,
    nextCursor: null,
    error: null,
    loadingMore: false,
    moreError: null,
  });
  // The latest `read` without making it an effect dependency.
  const reader = useRef(read);
  useEffect(() => {
    reader.current = read;
  });

  useEffect(() => {
    if (path === null) return;
    const requestKey = `${path}#${String(version)}`;
    let cancelled = false;
    api<unknown>(path).then(
      (body) => {
        if (cancelled) return;
        const page = reader.current(body);
        setState({
          key: requestKey,
          scope,
          items: page.items,
          nextCursor: page.nextCursor,
          error: null,
          loadingMore: false,
          moreError: null,
        });
      },
      (err: unknown) => {
        if (cancelled) return;
        setState((s) => ({
          ...s,
          key: requestKey,
          scope,
          items: s.scope === scope ? s.items : null,
          error: errorMessage(err),
        }));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [path, version, scope]);

  const settled = key !== null && state.key === key;
  const hasMore = settled && state.nextCursor !== null;

  const loadMore = useCallback(() => {
    if (!settled || state.nextCursor === null || state.loadingMore || path === null) return;
    const from = state.key;
    const cursor = state.nextCursor;
    setState((s) => ({ ...s, loadingMore: true, moreError: null }));
    api<unknown>(
      `${path}${path.includes('?') ? '&' : '?'}cursor=${encodeURIComponent(cursor)}`,
    ).then(
      (body) => {
        const page = reader.current(body);
        setState((s) => {
          // A newer first page replaced the list meanwhile: drop this stale page.
          if (s.key !== from) return s;
          const seen = new Set((s.items ?? []).map((t) => t.id));
          return {
            ...s,
            items: [...(s.items ?? []), ...page.items.filter((t) => !seen.has(t.id))],
            nextCursor: page.nextCursor,
            loadingMore: false,
          };
        });
      },
      (err: unknown) => {
        setState((s) =>
          s.key === from ? { ...s, loadingMore: false, moreError: errorMessage(err) } : s,
        );
      },
    );
  }, [settled, state.nextCursor, state.loadingMore, state.key, path]);

  const setItems = useCallback((update: (items: T[] | null) => T[] | null) => {
    setState((s) => ({ ...s, items: update(s.items) }));
  }, []);

  const items = state.scope === scope ? state.items : null;
  return {
    items,
    error: settled ? state.error : null,
    loading: key !== null && !settled,
    hasMore,
    loadingMore: state.loadingMore,
    moreError: state.moreError,
    loadMore,
    setItems,
  };
}
