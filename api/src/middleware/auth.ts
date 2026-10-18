import type { NextFunction, Request, Response } from 'express';
import { AUTH_COOKIE, verifyAuthToken } from '../lib/jwt.js';
import { unauthorized } from '../lib/errors.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: { id: string };
    }
  }
}

/**
 * Verifies the session JWT's signature and expiry only: no database lookup per request. Every
 * query is scoped by this user id, so a token for a user that no longer exists reads nothing.
 * `/api/auth/me` still looks the user up (the client's session check).
 */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const cookies = req.cookies as Record<string, string | undefined>;
  const token = cookies[AUTH_COOKIE];
  const userId = token ? verifyAuthToken(token) : null;
  if (!userId) throw unauthorized();
  req.user = { id: userId };
  next();
}

/** The authenticated user. Only call from routes behind requireAuth. */
export function currentUser(req: Request): { id: string } {
  if (!req.user) throw unauthorized();
  return req.user;
}
