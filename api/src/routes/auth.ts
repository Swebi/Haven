import bcrypt from 'bcrypt';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { env, isProduction } from '../env.js';
import { HttpError, unauthorized } from '../lib/errors.js';
import { AUTH_COOKIE, AUTH_COOKIE_MAX_AGE_MS, signAuthToken } from '../lib/jwt.js';
import { prisma } from '../lib/prisma.js';
import { currentUser, requireAuth } from '../middleware/auth.js';
import { ensureDemoLedger } from '../services/demo-seed.js';
import { DEMO_EMAIL } from '../services/demo-user.js';

const BCRYPT_ROUNDS = 12;
// Compared against when the email is unknown, so login timing does not reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

const credentials = z.object({
  email: z.email('Enter a valid email address.').trim().toLowerCase().max(254),
  password: z.string().min(1, 'Enter your password.').max(200),
});

const registration = credentials.extend({
  password: z.string().min(8, 'Use at least 8 characters for your password.').max(200),
});

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: isProduction,
  path: '/',
} as const;

function setSession(res: Response, userId: string): void {
  res.cookie(AUTH_COOKIE, signAuthToken(userId), {
    ...cookieOptions,
    maxAge: AUTH_COOKIE_MAX_AGE_MS,
  });
}

export const authRouter = Router();

authRouter.post('/register', async (req, res) => {
  const { email, password } = registration.parse(req.body);
  if (email === DEMO_EMAIL) {
    throw new HttpError(409, 'That email is reserved. Use a different one.', 'email_taken');
  }
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing)
    throw new HttpError(
      409,
      'An account with this email already exists. Sign in instead.',
      'email_taken',
    );

  const user = await prisma.user.create({
    data: { email, passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS) },
    select: { id: true, email: true, isDemo: true },
  });
  setSession(res, user.id);
  res.status(201).json({ user });
});

authRouter.post('/login', async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  // The demo account has no usable password. Entry is POST /auth/demo only.
  if (!user || !ok || user.isDemo)
    throw new HttpError(401, 'That email and password do not match.', 'invalid_credentials');

  setSession(res, user.id);
  res.json({ user: { id: user.id, email: user.email, isDemo: user.isDemo } });
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(AUTH_COOKIE, cookieOptions);
  res.status(204).end();
});

/** Sign in as the shared demo. No password, no mailbox, and only when the demo is enabled. */
authRouter.post('/demo', async (_req, res) => {
  if (!env.DEMO_ENABLED) throw new HttpError(404, 'The demo is not available.', 'demo_disabled');
  await ensureDemoLedger();
  const user = await prisma.user.findUnique({
    where: { email: DEMO_EMAIL },
    select: { id: true, email: true, isDemo: true },
  });
  if (!user?.isDemo) throw new HttpError(404, 'The demo is not available.', 'demo_disabled');
  setSession(res, user.id);
  res.json({ user });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  // The one place the session is checked against the database: a deleted user signs out here.
  const user = await prisma.user.findUnique({
    where: { id: currentUser(req).id },
    select: { id: true, email: true, isDemo: true },
  });
  if (!user) throw unauthorized();
  res.json({ user });
});
