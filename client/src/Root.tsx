import { Suspense, useCallback, useState } from 'react';
import { App } from './appChunk';
import { FullPageStatus } from './components/FullPageStatus';
import { NavigationContext } from './context/navigation-context';
import { Landing } from './landing/Landing';
import { hasAuthHint } from './lib/authHint';

/**
 * `/` for a visitor with no session hint paints the landing at once: no router, no API call,
 * no app code. Everything else (a hint, another path, or a click from the landing into the
 * app) mounts the app chunk, which shows the usual loading screen while it checks `/me`.
 */
export function Root() {
  const [inApp, setInApp] = useState(() => window.location.pathname !== '/' || hasAuthHint());
  const enterApp = useCallback((to: string) => {
    window.history.pushState(null, '', to);
    setInApp(true);
  }, []);

  if (!inApp) {
    return (
      <NavigationContext value={enterApp}>
        {/* The same wrapper the build prerenders (landing/prerender.tsx), so React adopts it. */}
        <div data-shell style={{ display: 'contents' }}>
          <Landing />
        </div>
      </NavigationContext>
    );
  }
  return (
    <Suspense fallback={<FullPageStatus label="checking your session" />}>
      <App />
    </Suspense>
  );
}
