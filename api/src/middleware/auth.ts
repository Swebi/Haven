import type { NextFunction, Request, Response } from 'express';
import { AUTH_COOKIE, verifyAuthToken } from '../lib/jwt.js';
import { unauthorized } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: { id: string; email: string };
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const cookies = req.cookies as Record<string, string | undefined>;
  const token = cookies[AUTH_COOKIE];
  const userId = token ? verifyAuthToken(token) : null;
  if (!userId) throw unauthorized();

  // The user may have been deleted since the token was issued.
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true },
  });
  if (!user) throw unauthorized();

  req.user = user;
  next();
}

/** The authenticated user. Only call from routes behind requireAuth. */
export function currentUser(req: Request): { id: string; email: string } {
  if (!req.user) throw unauthorized();
  return req.user;
}
