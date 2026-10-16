import { Prisma } from '../generated/prisma/client.js';

/** Money is always a Decimal internally and a fixed two-decimal string on the wire. */
export function moneyToString(value: Prisma.Decimal): string {
  return value.toFixed(2);
}

export function parseMoney(raw: string): Prisma.Decimal {
  return new Prisma.Decimal(raw.replace(/,/g, ''));
}
