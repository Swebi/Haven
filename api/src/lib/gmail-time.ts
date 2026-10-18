import { google, type gmail_v1 } from 'googleapis';
import { decryptSecret } from './crypto.js';
import { clientForRefreshToken, googleErrorStatus, isGoogleConfigured } from './google.js';
import { prisma } from './prisma.js';

const RETRIES = 3;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A Gmail client for a connected user, or null when there is no usable connection. */
export async function gmailForUser(userId: string): Promise<gmail_v1.Gmail | null> {
  if (!isGoogleConfigured()) return null;
  const account = await prisma.googleAccount.findUnique({ where: { userId } });
  if (!account || account.status === 'NEEDS_RECONNECT') return null;
  return google.gmail({
    version: 'v1',
    auth: clientForRefreshToken(decryptSecret(account.refreshTokenEnc)),
  });
}

/**
 * When Gmail received a message (its internalDate), read with format "minimal" so no email
 * body is fetched. Null when the message is gone (404). 429 and 5xx back off and retry.
 */
export async function gmailReceivedAt(gmail: gmail_v1.Gmail, id: string): Promise<Date | null> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const { data } = await gmail.users.messages.get({ userId: 'me', id, format: 'minimal' });
      return data.internalDate ? new Date(Number(data.internalDate)) : null;
    } catch (err) {
      const status = googleErrorStatus(err);
      if (status === 404) return null;
      const transient = status === 429 || (status !== undefined && status >= 500);
      if (!transient || attempt >= RETRIES) throw err;
      await sleep(1000 * 2 ** attempt);
    }
  }
}
