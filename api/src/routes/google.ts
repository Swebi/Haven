import { Router } from 'express';
import { google } from 'googleapis';
import { z } from 'zod';
import { env } from '../env.js';
import { decryptSecret, encryptSecret } from '../lib/crypto.js';
import { consentUrl, createOAuthClient } from '../lib/google.js';
import { signOAuthState, verifyOAuthState } from '../lib/jwt.js';
import { prisma } from '../lib/prisma.js';
import { currentUser } from '../middleware/auth.js';
import { enqueueUserSync } from '../queue/sync-queue.js';

function backToClient(result: 'connected' | 'denied' | 'error', reason?: string): string {
  const url = new URL(env.CLIENT_URL);
  url.searchParams.set('google', result);
  if (reason) url.searchParams.set('reason', reason);
  return url.toString();
}

/** The OAuth callback. Public: Google redirects here, and the signed state identifies the user. */
export const googleCallbackRouter = Router();

const callbackQuery = z.object({
  code: z.string().optional(),
  state: z.string().optional(),
  error: z.string().optional(),
});

googleCallbackRouter.get('/callback', async (req, res) => {
  const { code, state, error } = callbackQuery.parse(req.query);
  if (error) {
    res.redirect(backToClient('denied'));
    return;
  }
  const userId = state ? verifyOAuthState(state) : null;
  if (!code || !userId) {
    res.redirect(backToClient('error', 'invalid_state'));
    return;
  }
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) {
    res.redirect(backToClient('error', 'invalid_state'));
    return;
  }

  try {
    const client = createOAuthClient();
    const { tokens } = await client.getToken(code);
    if (!tokens.refresh_token) {
      res.redirect(backToClient('error', 'no_refresh_token'));
      return;
    }
    if (!tokens.scope?.includes('gmail.readonly')) {
      res.redirect(backToClient('error', 'missing_scope'));
      return;
    }
    client.setCredentials(tokens);
    const profile = await google
      .gmail({ version: 'v1', auth: client })
      .users.getProfile({ userId: 'me' });
    const googleEmail = profile.data.emailAddress ?? 'unknown';

    const previous = await prisma.googleAccount.findUnique({ where: { userId } });
    const data = {
      googleEmail,
      refreshTokenEnc: encryptSecret(tokens.refresh_token),
      status: 'ACTIVE' as const,
      // A different mailbox starts its incremental sync from scratch.
      lastSyncAt: previous?.googleEmail === googleEmail ? previous.lastSyncAt : null,
    };
    await prisma.googleAccount.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
  } catch (err) {
    console.warn(
      '[google] OAuth callback failed:',
      err instanceof Error ? err.message : 'unknown error',
    );
    res.redirect(backToClient('error', 'exchange_failed'));
    return;
  }

  await enqueueUserSync(userId);
  res.redirect(backToClient('connected'));
});

/** Authenticated Google routes. */
export const googleRouter = Router();

googleRouter.get('/connect', (req, res) => {
  const { id } = currentUser(req);
  res.json({ url: consentUrl(signOAuthState(id)) });
});

googleRouter.get('/status', async (req, res) => {
  const { id } = currentUser(req);
  const account = await prisma.googleAccount.findUnique({
    where: { userId: id },
    select: { googleEmail: true, status: true, lastSyncAt: true },
  });
  res.json({
    connected: Boolean(account),
    googleEmail: account?.googleEmail ?? null,
    status: account?.status ?? null,
    lastSyncAt: account?.lastSyncAt?.toISOString() ?? null,
  });
});

googleRouter.delete('/', async (req, res) => {
  const { id } = currentUser(req);
  const account = await prisma.googleAccount.findUnique({ where: { userId: id } });
  if (account) {
    try {
      await createOAuthClient().revokeToken(decryptSecret(account.refreshTokenEnc));
    } catch (err) {
      // Already revoked or expired at Google: still forget it locally.
      console.warn('[google] revoke failed:', err instanceof Error ? err.message : 'unknown error');
    }
    await prisma.googleAccount.deleteMany({ where: { userId: id } });
  }
  // Imported transactions are kept on purpose.
  res.status(204).end();
});
