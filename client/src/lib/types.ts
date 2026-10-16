// Shapes returned by the Haven API. Written by hand on purpose: the client and api share no code.

export interface User {
  id: string;
  email: string;
}

export type TaggedBy = 'USER' | 'RULE';

export interface Transaction {
  id: string;
  direction: 'DEBIT' | 'CREDIT';
  /** Two-decimal string, e.g. "1250.50". Never parsed into a float for math. */
  amount: string;
  accountLast4: string;
  vpa: string;
  merchant: string;
  merchantKey: string;
  /** YYYY-MM-DD */
  txnDate: string;
  receivedAt: string;
  category: string | null;
  taggedBy: TaggedBy | null;
}

export interface MonthInfo {
  month: string;
  count: number;
  untagged: number;
}

export interface SummaryCategory {
  category: string | null;
  label: string;
  amount: string;
  count: number;
}

export interface Summary {
  month: string;
  total: string;
  count: number;
  categories: SummaryCategory[];
}

export interface GoogleStatus {
  connected: boolean;
  googleEmail: string | null;
  status: 'ACTIVE' | 'NEEDS_RECONNECT' | null;
  lastSyncAt: string | null;
}

export interface SyncResult {
  stored: number;
  unparsed: number;
  skipped: number;
}

export type SyncState = 'idle' | 'waiting' | 'active' | 'completed' | 'failed';

export interface SyncStatus {
  state: SyncState;
  /** YYYY-MM when the job syncs a single month, null for "new emails". */
  month: string | null;
  progress: number;
  result: SyncResult | null;
  error: string | null;
  finishedAt: string | null;
}
