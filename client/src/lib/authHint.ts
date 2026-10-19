// A hint, not a credential: "this browser had a session last time". It only decides what `/`
// paints first (the app's loading screen instead of the landing), so a returning user never
// sees the landing flash. The session itself is always verified with `/auth/me`. Set on login,
// register and a good `/me`; cleared on logout and on any 401.

const KEY = 'haven:authed';

export function hasAuthHint(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function setAuthHint(): void {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    // Storage can be unavailable (private mode); the landing then shows until `/me` is asked.
  }
}

export function clearAuthHint(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // See above.
  }
}
