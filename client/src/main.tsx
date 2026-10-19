import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { AuthProvider } from './context/AuthProvider';
import { ThemeProvider } from './context/ThemeProvider';
import { hasAuthHint } from './lib/authHint';
import { Root } from './Root';
import './index.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

const app = (
  <StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <Root />
      </AuthProvider>
    </ThemeProvider>
  </StrictMode>
);

// The built index.html carries the landing prerendered (vite-plugins/prerender-landing.ts).
// When the landing is what this visit shows, React adopts those nodes: nothing is painted
// twice and the entrance under way carries on. Otherwise the (hidden) shell is dropped.
const shell = root.querySelector(':scope > [data-shell]');
if (shell && window.location.pathname === '/' && !hasAuthHint()) {
  root.querySelector(':scope > script')?.remove();
  hydrateRoot(root, app);
} else {
  root.replaceChildren();
  createRoot(root).render(app);
}
