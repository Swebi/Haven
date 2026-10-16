import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../env.js';

const AUTH_TTL_SECONDS = 7 * 24 * 60 * 60;
const STATE_TTL_SECONDS = 10 * 60;

const authClaims = z.object({ sub: z.string(), typ: z.literal('auth') });
const stateClaims = z.object({ sub: z.string(), typ: z.literal('google-state') });

export const AUTH_COOKIE = 'spend_session';
export const AUTH_COOKIE_MAX_AGE_MS = AUTH_TTL_SECONDS * 1000;

function verify<T>(token: string, schema: z.ZodType<T>): T | null {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    const parsed = schema.safeParse(decoded);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function signAuthToken(userId: string): string {
  return jwt.sign({ typ: 'auth' }, env.JWT_SECRET, {
    subject: userId,
    expiresIn: AUTH_TTL_SECONDS,
    algorithm: 'HS256',
  });
}

/** Returns the user id, or null for a missing/invalid/expired token. */
export function verifyAuthToken(token: string): string | null {
  return verify(token, authClaims)?.sub ?? null;
}

/** Short-lived OAuth `state` that binds the Google callback to the user who started it. */
export function signOAuthState(userId: string): string {
  return jwt.sign({ typ: 'google-state' }, env.JWT_SECRET, {
    subject: userId,
    expiresIn: STATE_TTL_SECONDS,
    algorithm: 'HS256',
  });
}

export function verifyOAuthState(token: string): string | null {
  return verify(token, stateClaims)?.sub ?? null;
}
