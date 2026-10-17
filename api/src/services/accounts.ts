import type { InstrumentKind } from '../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import { sanitizeLast4 } from '../parsers/index.js';

export interface AccountKey {
  bank: string;
  instrument: InstrumentKind;
  last4: string | null;
}

const keyOf = (k: { bank: string; instrument: InstrumentKind; last4: string }) =>
  `${k.bank}|${k.instrument}|${k.last4}`;

/** The map key for one parsed transaction, or null when it has no usable last 4. */
export function accountKey(k: AccountKey): string | null {
  const last4 = sanitizeLast4(k.last4);
  return last4 ? keyOf({ ...k, last4 }) : null;
}

/**
 * Find or create the Account for every (bank, kind, last4) in the batch. Race-safe: insert with
 * ON CONFLICT DO NOTHING (createMany skipDuplicates), then select. Returns accountKey -> id.
 * Keys without a valid last 4 are skipped, so those payments are stored unlinked.
 */
export async function resolveAccounts(
  userId: string,
  keys: readonly AccountKey[],
): Promise<Map<string, string>> {
  const wanted = new Map<string, { bank: string; kind: InstrumentKind; last4: string }>();
  for (const k of keys) {
    // Re-sanitized here so nothing but 4 digits can ever reach the Account table.
    const last4 = sanitizeLast4(k.last4);
    if (!last4) continue;
    wanted.set(keyOf({ ...k, last4 }), { bank: k.bank, kind: k.instrument, last4 });
  }
  const ids = new Map<string, string>();
  if (wanted.size === 0) return ids;

  const rows = [...wanted.values()];
  await prisma.account.createMany({
    data: rows.map((r) => ({ userId, ...r })),
    skipDuplicates: true,
  });
  const found = await prisma.account.findMany({
    where: { userId, OR: rows },
    select: { id: true, bank: true, kind: true, last4: true },
  });
  for (const a of found) ids.set(keyOf({ bank: a.bank, instrument: a.kind, last4: a.last4 }), a.id);
  return ids;
}
