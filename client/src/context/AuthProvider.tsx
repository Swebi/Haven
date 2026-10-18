import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { clear as clearLedger, preload as preloadLedger } from '@/lib/ledgerStore';
import type { User } from '@/lib/types';
import { AuthContext, type AuthValue } from './auth-context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthValue['status']>('loading');

  useEffect(() => {
    let cancelled = false;
    // The ledger's first data request goes out with the session check, not after it. A 401
    // there is ignored: the session check sends the user to log in.
    if (window.location.pathname === '/') preloadLedger(window.location.search);
    api<{ user: User }>('/auth/me')
      .then(({ user }) => {
        if (cancelled) return;
        setUser(user);
        setStatus('authenticated');
      })
      .catch(() => {
        if (cancelled) return;
        setUser(null);
        setStatus('anonymous');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { user } = await api<{ user: User }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    // Loads while the avatar smiles on the sign-in page, before the ledger mounts.
    clearLedger();
    preloadLedger('');
    setUser(user);
    setStatus('authenticated');
  }, []);

  const register = useCallback(async (email: string, password: string) => {
    const { user } = await api<{ user: User }>('/auth/register', {
      method: 'POST',
      body: { email, password },
    });
    clearLedger();
    preloadLedger('');
    setUser(user);
    setStatus('authenticated');
  }, []);

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' });
    clearLedger();
    setUser(null);
    setStatus('anonymous');
  }, []);

  const value = useMemo(
    () => ({ user, status, login, register, logout }),
    [user, status, login, register, logout],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}
