import { lazy, type ComponentType } from 'react';

/**
 * React.lazy with a preload. Once `preload()` has fetched the chunk, the component renders
 * synchronously on its first use (React reads a thenable that resolves at once), so a warmed
 * chunk never shows its Suspense fallback, not even for a frame.
 */
export function lazyWithPreload<P extends object>(
  load: () => Promise<{ default: ComponentType<P> }>,
) {
  let loaded: { default: ComponentType<P> } | null = null;
  let pending: Promise<{ default: ComponentType<P> }> | null = null;
  const preload = () => {
    pending ??= load().then((m) => (loaded = m));
    return pending;
  };
  // A thenable that calls back synchronously: once the chunk is in, React resolves the lazy
  // component in the same render instead of suspending.
  const ready = (m: { default: ComponentType<P> }) =>
    ({
      then: (resolve: (value: { default: ComponentType<P> }) => void) => {
        resolve(m);
      },
    }) as unknown as Promise<{ default: ComponentType<P> }>;
  const Component = lazy(() => (loaded ? ready(loaded) : preload()));
  return { Component, preload };
}
