import { lazy } from 'react';

// The app (router, auth pages, ledger) is its own chunk: the landing paints without it.
// Warmed when a visitor shows intent (hovering or focusing "log in" / "get started").
export const loadApp = () => import('./App');
export const App = lazy(loadApp);
