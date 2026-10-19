import { useSyncExternalStore } from 'react';

const subscribe = () => () => undefined;

/**
 * False while React adopts prerendered HTML (the landing's shell in index.html), true on every
 * render after it, and always true in a page rendered on the client. Lets a component render
 * what the build rendered first, then what this browser knows (its theme, say).
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
