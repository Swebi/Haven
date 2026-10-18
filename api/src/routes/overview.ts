import { Router } from 'express';
import { z } from 'zod';
import { accountIdParam, currentMonth, monthParam } from '../lib/month.js';
import { currentUser } from '../middleware/auth.js';
import { overviewFor } from '../services/ledger.js';

export const overviewRouter = Router();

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
  res.json(await overviewFor(userId, query.month ?? currentMonth(), query.accountId ?? null));
});
