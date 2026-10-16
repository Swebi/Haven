import { google } from 'googleapis';
import { env } from '../env.js';
import { HttpError } from './errors.js';

export const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';

export function isGoogleConfigured(): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REDIRECT_URI);
}

export function createOAuthClient() {
  if (!isGoogleConfigured()) {
    throw new HttpError(
      503,
      'Google sign-in is not configured on the server. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI in api/.env.',
      'google_not_configured',
    );
  }
  return new google.auth.OAuth2(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    env.GOOGLE_REDIRECT_URI,
  );
}

export function consentUrl(state: string): string {
  return createOAuthClient().generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: [GMAIL_SCOPE],
    state,
  });
}

/** An OAuth client that refreshes access tokens from a stored refresh token. */
export function clientForRefreshToken(refreshToken: string) {
  const client = createOAuthClient();
  client.setCredentials({ refresh_token: refreshToken });
  return client;
}

function errorField(err: unknown, ...path: string[]): unknown {
  let current: unknown = err;
  for (const key of path) {
    if (typeof current !== 'object' || current === null || !(key in current)) return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

/** True when Google says the refresh token is revoked, expired or otherwise unusable. */
export function isInvalidGrant(err: unknown): boolean {
  const code = errorField(err, 'response', 'data', 'error');
  if (code === 'invalid_grant' || code === 'unauthorized_client') return true;
  return err instanceof Error && /invalid_grant/i.test(err.message);
}

/** HTTP status from a googleapis/gaxios error, if any. */
export function googleErrorStatus(err: unknown): number | undefined {
  const status = errorField(err, 'response', 'status') ?? errorField(err, 'status');
  return typeof status === 'number' ? status : undefined;
}
