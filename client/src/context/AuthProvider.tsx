import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { clearAuthHint, hasAuthHint, setAuthHint } from '@/lib/authHint';
import type { User } from '@/lib/types';
import { AuthContext, type AuthValue } from './auth-context';

// The ledger's store lives in the app chunk; the landing never loads it.
const ledger = () => import('@/lib/ledgerStore');

/**
 * Whether the session is checked at boot. On `/` with no hint the visitor sees the landing,
 * which makes no API calls: the check waits until they enter the app (`ensureSession`).
 */
function checksAtBoot(): boolean {
  return window.location.pathname !== '/' || hasAuthHint();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthValue['status']>(() =>
    checksAtBoot() ? 'loading' : 'anonymous',
  );
  const checked = useRef(false);

  const check = useCallback(() => {
    if (checked.current) return () => undefined;
    checked.current = true;
    let cancelled = false;
    api<{ user: User }>('/auth/me')
      .then(({ user }) => {
        setAuthHint();
        if (cancelled) return;
        setUser(user);
        setStatus('authenticated');
      })
      .catch(() => {
        // A 401 already cleared the hint (lib/api.ts); a network error keeps it for next time.
        if (cancelled) return;
        setUser(null);
        setStatus('anonymous');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!checksAtBoot()) return;
    // The ledger's first data request goes out with the session check, not after it. A 401
    // there is ignored: the session check sends the user to log in.
    if (window.location.pathname === '/') {
      const search = window.location.search;
      void ledger().then((m) => {
        m.preload(search);
      });
    }
    const cancel = check();
    return () => {
      cancel();
      checked.current = false;
    };
  }, [check]);

  /** Entering the app from the landing: ask once, quietly (the status stays as it is meanwhile). */
  const ensureSession = useCallback(() => {
    check();
  }, [check]);

  const login = useCallback(async (email: string, password: string) => {
    const { user } = await api<{ user: User }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setAuthHint();
    checked.current = true;
    // Loads while the avatar smiles on the sign-in page, before the ledger mounts.
    const m = await ledger();
    m.clear();
    m.preload('');
    setUser(user);
    setStatus('authenticated');
  }, []);

  const register = useCallback(async (email: string, password: string) => {
    const { user } = await api<{ user: User }>('/auth/register', {
      method: 'POST',
      body: { email, password },
    });
    setAuthHint();
    checked.current = true;
    const m = await ledger();
    m.clear();
    m.preload('');
    setUser(user);
    setStatus('authenticated');
  }, []);

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' });
    clearAuthHint();
    (await ledger()).clear();
    setUser(null);
    setStatus('anonymous');
  }, []);

  const enterDemo = useCallback(async () => {
    const { user } = await api<{ user: User }>('/auth/demo', { method: 'POST' });
    setAuthHint();
    checked.current = true;
    const m = await ledger();
    m.clear();
    m.preload('');
    setUser(user);
    setStatus('authenticated');
  }, []);

  const value = useMemo(
    () => ({ user, status, login, register, logout, enterDemo, ensureSession }),
    [user, status, login, register, logout, enterDemo, ensureSession],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}
