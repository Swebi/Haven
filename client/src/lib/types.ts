// Shapes returned by the Haven API. Written by hand on purpose: the client and api share no code.

export interface User {
  id: string;
  email: string;
  /** The shared public demo. Gmail and real sync are off; the ledger is fictional. */
  isDemo: boolean;
}

/** AI = guessed by the ai-tagging queue; any hand tag replaces it. */
export type TaggedBy = 'USER' | 'RULE' | 'AI';

export interface Transaction {
  id: string;
  direction: 'DEBIT' | 'CREDIT';
  /** Two-decimal string, e.g. "1250.50". Never parsed into a float for math. */
  amount: string;
  /** The account or card the payment came from. Null when its alert carried no last 4. */
  accountId: string | null;
  account: AccountRef | null;
  vpa: string;
  upiRef: string | null;
  merchant: string;
  merchantKey: string;
  /** YYYY-MM-DD */
  txnDate: string;
  receivedAt: string;
  note: string | null;
  categoryId: string | null;
  category: CategoryRef | null;
  taggedBy: TaggedBy | null;
}

export type AccountKind = 'ACCOUNT' | 'CREDIT_CARD' | 'DEBIT_CARD';

/** A bank account or card. Only ever its last 4 digits: never a full number. */
export interface AccountRef {
  id: string;
  /** Bank id, e.g. "hdfc". Display names and logos are in lib/banks.ts. */
  bank: string;
  kind: AccountKind;
  /** Exactly 4 digits. */
  last4: string;
  nickname: string | null;
}

/** One row of GET /api/accounts. */
export interface Account extends AccountRef {
  paymentCount: number;
  /** YYYY-MM-DD, null when nothing is linked yet. */
  firstPaymentDate: string | null;
  lastPaymentDate: string | null;
}

export type CategoryKind = 'EXPENSE' | 'MOVEMENT' | 'INCOME';
export type CategoryDirection = 'DEBIT' | 'CREDIT' | 'BOTH';

/** A category as a payment carries it: enough to draw the row without the whole tree. */
export interface CategoryRef {
  id: string;
  name: string;
  icon: string;
  /** Set when the payment is tagged with a subcategory. */
  group: { id: string; name: string; icon: string } | null;
}

/** One node of GET /api/categories. Groups hold their subcategories in `children`. */
export interface CategoryNode {
  id: string;
  parentId: string | null;
  slug: string;
  name: string;
  description: string;
  icon: string;
  keywords: string[];
  kind: CategoryKind;
  directions: CategoryDirection;
  isSystem: boolean;
  usageCount: number;
  children: CategoryNode[];
}

export interface CategoriesResponse {
  categories: CategoryNode[];
  /** Up to 6 category ids, newest first. */
  recent: string[];
}

export interface MonthInfo {
  month: string;
  count: number;
  untagged: number;
}

export interface SummaryChild {
  categoryId: string;
  /** The category's own name; for payments tagged at group level, that is the group's name. */
  name: string;
  icon: string;
  total: string;
}

export interface SummaryGroup {
  categoryId: string;
  name: string;
  icon: string;
  total: string;
  children: SummaryChild[];
}

export interface MonthsResponse {
  /** Months with payments, newest first. */
  months: MonthInfo[];
  /** The first payment's day (IST), or null with no payments. */
  firstDate: string | null;
}

/** The transactions header counts for the range (and day): every payment, and its untagged and incoming parts. */
export interface Counts {
  count: number;
  untagged: number;
  /** Credits in the same set ("only incoming (N)"). */
  incoming: number;
}

/** One IST day of the heatmap. Sparse on the wire; the client fills empty days. */
export interface SpendDay {
  date: string;
  /** Same definition as the summary's "spent". */
  spent: string;
  hasUntagged: boolean;
  /** Every payment that day (the transactions header's "N payments" set). */
  count: number;
}

export interface DaysResponse {
  from: string;
  to: string;
  days: SpendDay[];
}

export interface Summary {
  /** The range the numbers are for (`to` clamped to today). */
  from: string;
  to: string;
  /** Spent: every debit (MOVEMENT included), untagged too. */
  total: string;
  spend: SummaryGroup[];
  /** `count` only decides whether the Untagged row shows; it is never printed. */
  untagged: { total: string; count: number };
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

/** Real progress reported by the worker: emails found and read so far. */
export interface SyncProgress {
  phase: 'listing' | 'reading';
  found: number;
  processed: number;
}

/** A few computed numbers about one month, used by the jokes on the sync screen. */
export interface QuipStats {
  month: string;
  payments: number;
  /** vendor families (swiggy, zomato, amazon, uber, blinkit, zepto, chai) seen this month */
  flags: Record<string, boolean>;
  topVendor: { name: string; count: number } | null;
  smallPayments: number;
  biggest: { amount: string; merchant: string } | null;
  busiestWeekday: string | null;
}

export interface SyncStatus {
  state: SyncState;
  /** YYYY-MM when the job syncs a single month, null for "new emails". */
  month: string | null;
  progress: SyncProgress | null;
  result: SyncResult | null;
  error: string | null;
  finishedAt: string | null;
}

/** One month of cash flow. MOVEMENT categories are excluded from every field. */
export interface CashflowMonth {
  month: string;
  /** Credits (untagged included). Two-decimal string. */
  incoming: string;
  /** Debits (untagged included). Equals the summary's "spent" total for the month. */
  outgoing: string;
  /** incoming - outgoing, may start with "-". */
  net: string;
  /** Payments behind incoming / outgoing (MOVEMENT excluded, like the amounts). */
  incomingCount: number;
  outgoingCount: number;
}

export interface Overview {
  /** The current month and the 5 before it, oldest first, zero-filled. */
  window: CashflowMonth[];
  /** The selected month, also when it is older than the window. */
  selected: CashflowMonth;
}

/** relink-accounts counts, reported by the worker. */
export interface RelinkProgress {
  total: number;
  scanned: number;
  linked: number;
  /** Payments whose email carries no last 4. */
  unlinked: number;
}

/** ai-tagging progress, in vendors. */
export interface AiTagProgress {
  total: number;
  processed: number;
  tagged: number;
}

export interface AiTagStatus {
  state: SyncState;
  progress: AiTagProgress | null;
  result: { vendors: number; tagged: number } | null;
  error: string | null;
  finishedAt: string | null;
}

export interface RelinkStatus {
  state: SyncState;
  progress: RelinkProgress | null;
  result: RelinkProgress | null;
  error: string | null;
  finishedAt: string | null;
}
