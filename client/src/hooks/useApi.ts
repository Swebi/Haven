import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';

interface State<T> {
  key: string | null;
  scope: string | null;
  data: T | null;
  error: string | null;
}

/**
 * GET `path` whenever it or `version` changes. Pass null to skip.
 * Keeps the previous data while a new request is in flight so the UI can dim instead of blank,
 * but only within one `scope` (default: the path). When the scope changes, such as a new month,
 * the old data is dropped so the UI shows a skeleton instead of another month's numbers.
 */
export function useApi<T>(path: string | null, version = 0, scope: string | null = path) {
  const key = path === null ? null : `${path}#${version}`;
  const [state, setState] = useState<State<T>>({
    key: null,
    scope: null,
    data: null,
    error: null,
  });

  useEffect(() => {
    if (path === null) return;
    const requestKey = `${path}#${version}`;
    let cancelled = false;
    api<T>(path).then(
      (data) => {
        if (!cancelled) setState({ key: requestKey, scope, data, error: null });
      },
      (err: unknown) => {
        if (!cancelled)
          setState((s) => ({
            key: requestKey,
            scope,
            data: s.scope === scope ? s.data : null,
            error: errorMessage(err),
          }));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [path, version, scope]);

  const setData = useCallback((update: (data: T | null) => T | null) => {
    setState((s) => ({ ...s, data: update(s.data) }));
  }, []);

  const loading = key !== null && state.key !== key;
  const data = state.scope === scope ? state.data : null;
  return { data, error: loading ? null : state.error, loading, setData };
}
