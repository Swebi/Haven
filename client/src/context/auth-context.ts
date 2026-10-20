import { createContext, useContext } from 'react';
import type { User } from '@/lib/types';

export interface AuthValue {
  user: User | null;
  status: 'loading' | 'authenticated' | 'anonymous';
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Signs in as the shared demo and preloads the ledger. No password. */
  enterDemo: () => Promise<void>;
  /** Checks the session once if boot skipped it (the landing makes no API calls). */
  ensureSession: () => void;
}

export const AuthContext = createContext<AuthValue | null>(null);

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
