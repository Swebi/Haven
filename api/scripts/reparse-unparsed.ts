import 'dotenv/config';
import { categorizer } from '../src/categorizer/index.js';
import { parseMoney } from '../src/lib/money.js';
import { gmailForUser, gmailReceivedAt } from '../src/lib/gmail-time.js';
import { prisma } from '../src/lib/prisma.js';
import { parseText, redactSensitive } from '../src/parsers/index.js';
import { accountKey, resolveAccounts } from '../src/services/accounts.js';
import { compatibleDirections } from '../src/services/tagging.js';

/**
 * Runs the current parsers over the stored UnparsedEmail rows. Rows that now parse become
 * transactions and are removed from UnparsedEmail. Run it after adding or fixing a parser,
 * because a sync skips message ids it has already recorded as unparsed.
 */
async function main(): Promise<void> {
  const rows = await prisma.unparsedEmail.findMany();
  let imported = 0;
  let duplicates = 0;
  let stillUnparsed = 0;
  // The stored row has no arrival time, so ask Gmail for it (no body is read). One client per user.
  const gmails = new Map<string, Awaited<ReturnType<typeof gmailForUser>>>();

  for (const row of rows) {
    const match = parseText(row.bodyText);
    if (!match) {
      stillUnparsed += 1;
      continue;
    }
    const txn = match.transaction;
    if (!gmails.has(row.userId)) gmails.set(row.userId, await gmailForUser(row.userId));
    const gmail = gmails.get(row.userId);
    // Without Gmail the time is unknown; seenAt then falls on another day and the UI hides it.
    const receivedAt = (gmail && (await gmailReceivedAt(gmail, row.gmailMessageId))) ?? row.seenAt;
    const rule = (await categorizer.categorize(row.userId, [txn], prisma)).get(txn.merchantKey);
    const category = rule
      ? await prisma.category.findUnique({ where: { id: rule }, select: { directions: true } })
      : null;
    const categoryId =
      rule && category && compatibleDirections(txn.direction).includes(category.directions)
        ? rule
        : null;

    const key = accountKey(txn);
    const accountId = key ? ((await resolveAccounts(row.userId, [txn])).get(key) ?? null) : null;

    const result = await prisma.transaction.createMany({
      data: [
        {
          userId: row.userId,
          gmailMessageId: row.gmailMessageId,
          upiRef: txn.upiRef,
          direction: txn.direction,
          amount: parseMoney(txn.amount),
          accountLast4: txn.last4,
          accountId,
          vpa: txn.vpa,
          merchant: txn.merchant,
          merchantKey: txn.merchantKey,
          txnDate: new Date(`${txn.txnDate}T00:00:00Z`),
          receivedAt,
          categoryId,
          taggedBy: categoryId ? 'RULE' : null,
        },
      ],
      skipDuplicates: true,
    });
    if (result.count > 0) imported += 1;
    else duplicates += 1;
    await prisma.unparsedEmail.delete({
      where: {
        userId_gmailMessageId: { userId: row.userId, gmailMessageId: row.gmailMessageId },
      },
    });
  }

  console.log(
    `imported ${imported}, already present ${duplicates}, still unparsed ${stillUnparsed}`,
  );
}

main()
  .catch((err: unknown) => {
    // Prisma errors can quote row values: redact before logging.
    console.error(redactSensitive(err instanceof Error ? (err.stack ?? err.message) : String(err)));
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
