import { Router } from 'express';
import { z } from 'zod';
import { accountIdParam, currentMonth, monthParam, shiftMonth } from '../lib/month.js';
import { currentUser } from '../middleware/auth.js';
import { cashflowByMonth, cashflowForMonth, cashflowToWire } from '../services/cashflow.js';

export const overviewRouter = Router();

/** The chart always shows this many months, ending at the current calendar month. */
const WINDOW_MONTHS = 6;

/**
 * GET /api/overview?month=YYYY-MM[&accountId=]
 * `window`: the current month and the 5 before it, oldest first, zero-filled. It never moves
 * with the selection. `selected`: the same row for the selected month (default: this month),
 * looked up separately only when it falls outside the window.
 */
overviewRouter.get('/', async (req, res) => {
  const { id: userId } = currentUser(req);
  const query = z
    .object({ month: monthParam.optional(), accountId: accountIdParam })
    .parse(req.query);
  const last = currentMonth();
  const first = shiftMonth(last, -(WINDOW_MONTHS - 1));
  const month = query.month ?? last;

  const window = await cashflowByMonth(userId, first, last, query.accountId);
  const selected =
    window.find((w) => w.month === month) ??
    (await cashflowForMonth(userId, month, query.accountId));

  res.json({ window: window.map(cashflowToWire), selected: cashflowToWire(selected) });
});
