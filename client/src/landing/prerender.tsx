// Build time only (vite-plugins/prerender-landing.ts): the landing as static HTML for
// index.html, so a first visit paints from the HTML and CSS before any JS arrives. Never
// imported by the app: react-dom/server stays out of every client chunk.
import { renderToString } from 'react-dom/server';
import { AuthContext, type AuthValue } from '@/context/auth-context';
import { ThemeContext, type ThemeValue } from '@/context/theme-context';
import { Landing } from './Landing';

const noop = () => undefined;
const anonymous: AuthValue = {
  user: null,
  status: 'anonymous',
  login: () => Promise.resolve(),
  register: () => Promise.resolve(),
  logout: () => Promise.resolve(),
  enterDemo: () => Promise.resolve(),
  ensureSession: noop,
};
// The theme is applied by index.html's inline script before paint; the static toggle icon is
// corrected when React takes over.
const theme: ThemeValue = { preference: 'system', resolved: 'light', setPreference: noop };

export function renderLanding(): string {
  return renderToString(
    <ThemeContext value={theme}>
      <AuthContext value={anonymous}>
        <div data-shell style={{ display: 'contents' }}>
          <Landing />
        </div>
      </AuthContext>
    </ThemeContext>,
  );
}
