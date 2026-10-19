import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { ThemeContext, type ThemePreference } from './theme-context';

const STORAGE_KEY = 'spend-theme';
const query = '(prefers-color-scheme: dark)';
/** A theme switch fades colours for --dur-base (`.theme-fade` in index.css), then lets go. */
const FADE_MS = 260;
let fadeTimer: ReturnType<typeof setTimeout> | undefined;

function readStored(): ThemePreference {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
}

function subscribeToSystem(callback: () => void) {
  const mql = window.matchMedia(query);
  mql.addEventListener('change', callback);
  return () => {
    mql.removeEventListener('change', callback);
  };
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setStoredPreference] = useState<ThemePreference>(readStored);
  // A user's switch fades the colours; the system flipping underneath does not.
  const setPreference = useCallback((next: ThemePreference) => {
    const html = document.documentElement;
    html.classList.add('theme-fade');
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => {
      html.classList.remove('theme-fade');
    }, FADE_MS);
    setStoredPreference(next);
  }, []);
  const systemDark = useSyncExternalStore(
    subscribeToSystem,
    () => window.matchMedia(query).matches,
    // Adopting the prerendered landing: its markup assumed light (see ThemeToggle).
    () => false,
  );
  const resolved = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolved === 'dark');
    try {
      if (preference === 'system') localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, preference);
    } catch {
      // Storage can be unavailable (private mode); the theme still applies for this session.
    }
  }, [preference, resolved]);

  const value = useMemo(
    () => ({ preference, resolved, setPreference }),
    [preference, resolved, setPreference],
  );
  return <ThemeContext value={value}>{children}</ThemeContext>;
}
