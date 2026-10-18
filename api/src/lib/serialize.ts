import type { Account } from '../generated/prisma/client.js';

/** An account or card on the wire: last 4 only, never more. */
export function serializeAccount(a: Account) {
  return { id: a.id, bank: a.bank, kind: a.kind, last4: a.last4, nickname: a.nickname };
}

/** A payment on the wire: the list's rows and the tag endpoint's answer. */
export interface WireTransaction {
  id: string;
  direction: 'DEBIT' | 'CREDIT';
  amount: string;
  accountId: string | null;
  account: ReturnType<typeof serializeAccount> | null;
  vpa: string;
  upiRef: string | null;
  merchant: string;
  merchantKey: string;
  txnDate: string;
  receivedAt: string;
  note: string | null;
  categoryId: string | null;
  category: {
    id: string;
    name: string;
    icon: string;
    group: { id: string; name: string; icon: string } | null;
  } | null;
  taggedBy: 'USER' | 'RULE' | 'AI' | null;
}

/** A transaction as the list query returns it (see TRANSACTION_ROW_COLUMNS): already wire-ready. */
export interface TransactionRow {
  id: string;
  direction: 'DEBIT' | 'CREDIT';
  amount: string;
  accountId: string | null;
  account_bank: string | null;
  account_kind: Account['kind'] | null;
  account_last4: string | null;
  account_nickname: string | null;
  vpa: string;
  upiRef: string | null;
  merchant: string;
  merchantKey: string;
  txnDate: string;
  receivedAt: string;
  note: string | null;
  categoryId: string | null;
  category_name: string | null;
  category_icon: string | null;
  group_id: string | null;
  group_name: string | null;
  group_icon: string | null;
  taggedBy: 'USER' | 'RULE' | 'AI' | null;
}

/** A joined row (TRANSACTION_ROW_COLUMNS) on the wire. */
export function serializeTransactionRow(r: TransactionRow): WireTransaction {
  return {
    id: r.id,
    direction: r.direction,
    amount: r.amount,
    accountId: r.accountId,
    account:
      r.accountId && r.account_bank && r.account_kind && r.account_last4
        ? {
            id: r.accountId,
            bank: r.account_bank,
            kind: r.account_kind,
            last4: r.account_last4,
            nickname: r.account_nickname,
          }
        : null,
    vpa: r.vpa,
    upiRef: r.upiRef,
    merchant: r.merchant,
    merchantKey: r.merchantKey,
    txnDate: r.txnDate,
    receivedAt: r.receivedAt,
    note: r.note,
    categoryId: r.categoryId,
    category:
      r.categoryId && r.category_name !== null && r.category_icon !== null
        ? {
            id: r.categoryId,
            name: r.category_name,
            icon: r.category_icon,
            group:
              r.group_id && r.group_name !== null && r.group_icon !== null
                ? { id: r.group_id, name: r.group_name, icon: r.group_icon }
                : null,
          }
        : null,
    taggedBy: r.taggedBy,
  };
}
