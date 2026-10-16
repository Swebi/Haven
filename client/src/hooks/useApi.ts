import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';

interface State<T> {
  key: string | null;
  data: T | null;
  error: string | null;
}

/**
 * GET `path` whenever it or `version` changes. Pass null to skip.
 * Keeps the previous data while a new request is in flight so the UI can dim instead of blank.
 */
export function useApi<T>(path: string | null, version = 0) {
  const key = path === null ? null : `${path}#${version}`;
  const [state, setState] = useState<State<T>>({ key: null, data: null, error: null });

  useEffect(() => {
    if (path === null) return;
    const requestKey = `${path}#${version}`;
    let cancelled = false;
    api<T>(path).then(
      (data) => {
        if (!cancelled) setState({ key: requestKey, data, error: null });
      },
      (err: unknown) => {
        if (!cancelled)
          setState((s) => ({ key: requestKey, data: s.data, error: errorMessage(err) }));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [path, version]);

  const setData = useCallback((update: (data: T | null) => T | null) => {
    setState((s) => ({ ...s, data: update(s.data) }));
  }, []);

  const loading = key !== null && state.key !== key;
  return { data: state.data, error: loading ? null : state.error, loading, setData };
}
