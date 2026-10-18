import 'dotenv/config';
import { gmailForUser, gmailReceivedAt } from '../src/lib/gmail-time.js';
import { prisma } from '../src/lib/prisma.js';
import { redactSensitive } from '../src/parsers/index.js';

const BATCH = 10;
const PAUSE_MS = 250;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Restores the real arrival time of payments whose receivedAt is not when the alert arrived
 * (rows imported by emails:reparse got the time the email was first set aside). Those rows are
 * found by their receivedAt falling on another India day than txnDate. For each one it asks
 * Gmail for the message's internalDate (no body is read) and sets ONLY receivedAt.
 */
async function main(): Promise<void> {
  const rows = await prisma.$queryRaw<{ id: string; userId: string; gmailMessageId: string }[]>`
    SELECT "id", "userId", "gmailMessageId" FROM "Transaction"
    WHERE (("receivedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::date <> "txnDate"`;

  let fixed = 0;
  let missing = 0;
  let skipped = 0;
  const byUser = new Map<string, typeof rows>();
  for (const row of rows) byUser.set(row.userId, [...(byUser.get(row.userId) ?? []), row]);
  for (const [userId, userRows] of byUser) {
    const gmail = await gmailForUser(userId);
    if (!gmail) {
      skipped += userRows.length;
      continue;
    }
    for (let i = 0; i < userRows.length; i += BATCH) {
      const batch = userRows.slice(i, i + BATCH);
      const times = await Promise.all(batch.map((r) => gmailReceivedAt(gmail, r.gmailMessageId)));
      for (const [n, row] of batch.entries()) {
        const receivedAt = times[n];
        if (!receivedAt) {
          missing += 1;
          continue;
        }
        await prisma.transaction.updateMany({
          where: { id: row.id, userId },
          data: { receivedAt },
        });
        fixed += 1;
      }
      if (i + BATCH < userRows.length) await sleep(PAUSE_MS);
    }
  }
  console.log(
    `checked ${rows.length}, fixed ${fixed}, email gone ${missing}, no gmail connection ${skipped}`,
  );
}

main()
  .catch((err: unknown) => {
    // Prisma errors can quote row values: redact before logging.
    console.error(redactSensitive(err instanceof Error ? (err.stack ?? err.message) : String(err)));
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
