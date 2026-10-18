import { Router } from 'express';
import { z } from 'zod';
import { dayParam, defaultRange, isMonthRange, rangeQuery, todayIst } from '../lib/day.js';
import { accountIdParam } from '../lib/month.js';
import { currentUser } from '../middleware/auth.js';
import {
  accountsFor,
  categoryTreeFor,
  countsFor,
  daysFor,
  googleStatusFor,
  listDates,
  monthsFor,
  overviewFor,
  summaryFor,
} from '../services/ledger.js';
import { defaultDir, dirParam, listTransactions, sortParam } from '../services/transaction-list.js';
import { aiStatusFor, syncStatusFor } from './sync.js';

export const dashboardRouter = Router();

const CORE = ['months', 'google', 'categories', 'accounts', 'sync', 'ai'] as const;
type CorePart = (typeof CORE)[number];
const GROUPS: Record<string, readonly string[]> = { core: CORE, range: ['range'], list: ['list'] };
const NAMES = new Set<string>([...CORE, 'range', 'list']);

const query = z.object({
  /**
   * Which parts to compute, comma separated (default: everything).
   * - core (or any of its members): months, google, categories, accounts, sync, ai.
   * - range: overview, summary, heatmap days and header counts for the range and account.
   * - list: the first page of transactions (the same as GET /transactions without a cursor).
   */
  parts: z
    .string()
    .optional()
    .transform((v, ctx) => {
      const out = new Set<string>();
      for (const p of (v ?? 'core,range,list').split(',').filter(Boolean)) {
        const members = GROUPS[p] ?? (NAMES.has(p) ? [p] : null);
        if (!members) {
          ctx.addIssue({ code: 'custom', message: `Unknown part "${p}".` });
          return z.NEVER;
        }
        for (const m of members) out.add(m);
      }
      return out;
    }),
  accountId: accountIdParam,
  day: dayParam.optional(),
  untagged: z.enum(['0', '1']).optional(),
  incoming: z.enum(['0', '1']).optional(),
  group: z.string().min(1).max(64).optional(),
  sort: sortParam,
  dir: dirParam,
});

/**
 * GET /api/dashboard: everything the ledger's first paint needs in one round trip, computed by
 * the same functions as the single-purpose endpoints and run in parallel. Each part has exactly
 * the shape of the endpoint it replaces (`months` is GET /months, `overview` is GET /overview,
 * and so on).
 *
 * The range is `?from=&to=` (validated like every range endpoint). Without it, the server picks
 * the page's default (this month, or the newest month with payments) and returns it as `range`,
 * so the first load needs no second round trip. The overview's month follows the range: the
 * range's month when it is exactly one calendar month, else the month it ends in.
 */
dashboardRouter.get('/', async (req, res) => {
  const { id: userId } = currentUser(req);
  const q = query.parse(req.query);
  const accountId = q.accountId ?? null;
  const today = todayIst();
  const hasRange = req.query.from !== undefined || req.query.to !== undefined;

  const want = (p: CorePart) => q.parts.has(p);
  const months = want('months') || !hasRange ? monthsFor(userId, null) : null;
  const range = hasRange
    ? rangeQuery.parse(req.query)
    : defaultRange(
        today,
        (await (months as NonNullable<typeof months>)).months.map((m) => m.month),
      );
  const { from, to } = range;
  const day = q.day ?? null;

  const ranged = q.parts.has('range');
  const list = q.parts.has('list');
  const dates = listDates(from, to, day);
  const sort = q.sort;

  const [
    monthsData,
    google,
    categories,
    accounts,
    sync,
    ai,
    overview,
    summary,
    days,
    counts,
    transactions,
  ] = await Promise.all([
    want('months') ? months : undefined,
    want('google') ? googleStatusFor(userId) : undefined,
    want('categories') ? categoryTreeFor(userId) : undefined,
    want('accounts') ? accountsFor(userId) : undefined,
    want('sync') ? syncStatusFor(userId) : undefined,
    want('ai') ? aiStatusFor(userId) : undefined,
    ranged
      ? overviewFor(userId, (isMonthRange(range, today) ? from : to).slice(0, 7), accountId)
      : undefined,
    ranged ? summaryFor(userId, from, to, accountId) : undefined,
    ranged ? daysFor(userId, from, to, accountId) : undefined,
    ranged ? countsFor(userId, from, to, day, accountId) : undefined,
    list
      ? listTransactions(
          {
            userId,
            start: dates.gte,
            end: dates.lt,
            untagged: q.untagged === '1',
            incoming: q.incoming === '1',
            accountId,
            groupId: q.group ?? null,
          },
          sort,
          q.dir ?? defaultDir(sort),
          undefined,
        )
      : undefined,
  ]);

  res.json({
    range: { from, to },
    ...(want('months') ? { months: monthsData } : {}),
    ...(want('google') ? { google } : {}),
    ...(want('categories') ? { categories } : {}),
    ...(want('accounts') ? { accounts } : {}),
    ...(want('sync') ? { sync } : {}),
    ...(want('ai') ? { ai } : {}),
    ...(ranged ? { overview, summary, days, counts } : {}),
    ...(list ? { transactions } : {}),
  });
});
