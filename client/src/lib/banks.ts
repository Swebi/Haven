// Banks Haven knows how to name and draw. The API stores only the id ("hdfc").
import type { AccountKind, AccountRef } from './types';

export interface Bank {
  id: string;
  name: string;
  /** Mono monogram for the fallback chip. */
  shortName: string;
  /** Official mark under client/public/banks, or null for the monogram. Never recoloured. */
  logo: string | null;
}

export const BANKS: Record<string, Bank> = {
  hdfc: { id: 'hdfc', name: 'HDFC Bank', shortName: 'HDFC', logo: '/banks/hdfc.png' },
};

/** A bank we have no entry for still gets a name and a monogram. */
export function bankFor(id: string): Bank {
  return (
    BANKS[id] ?? { id, name: id.toUpperCase(), shortName: id.slice(0, 4).toUpperCase(), logo: null }
  );
}

export const KIND_LABEL: Record<AccountKind, string> = {
  ACCOUNT: 'bank account',
  CREDIT_CARD: 'credit card',
  DEBIT_CARD: 'debit card',
};

const BULLETS = String.fromCharCode(0x2022).repeat(4);

/** "1234" -> "•••• 1234". The only way a number is ever shown. */
export function maskLast4(last4: string): string {
  return `${BULLETS} ${last4}`;
}

/** "HDFC credit card •••• 3579", or the nickname when there is one. */
export function accountLabel(a: AccountRef): string {
  return a.nickname ?? `${bankFor(a.bank).shortName} ${KIND_LABEL[a.kind]}`;
}
