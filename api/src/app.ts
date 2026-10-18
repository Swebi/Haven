import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import express, { Router } from 'express';
import { env } from './env.js';
import { notFound } from './lib/errors.js';
import { requireAuth } from './middleware/auth.js';
import { basicAuth } from './middleware/basicAuth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { perfEnabled, perfTiming } from './middleware/perf-timing.js';
import { aiQueue } from './queue/ai-queue.js';
import { syncQueue } from './queue/sync-queue.js';
import { accountsRouter } from './routes/accounts.js';
import { authRouter } from './routes/auth.js';
import { categoriesRouter } from './routes/categories.js';
import { dashboardRouter } from './routes/dashboard.js';
import { googleCallbackRouter, googleRouter } from './routes/google.js';
import { overviewRouter } from './routes/overview.js';
import { statsRouter } from './routes/stats.js';
import { syncRouter } from './routes/sync.js';
import { dataRouter } from './routes/transactions.js';

function bullBoard(): express.Router {
  const serverAdapter = new ExpressAdapter();
  serverAdapter.setBasePath('/admin/queues');
  createBullBoard({
    queues: [new BullMQAdapter(syncQueue), new BullMQAdapter(aiQueue)],
    serverAdapter,
    options: { uiConfig: { boardTitle: 'Haven' } },
  });
  return serverAdapter.getRouter() as express.Router;
}

export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  // TEMPORARY (performance pass): timing per request, only with HAVEN_PERF=1.
  if (perfEnabled) app.use(perfTiming);

  app.use(compression());

  app.use('/admin/queues', basicAuth(env.BULL_BOARD_USER, env.BULL_BOARD_PASS), bullBoard());

  app.use(express.json({ limit: '50kb' }));
  app.use(cookieParser());

  const api = Router();
  // Private data: never stored by shared caches, always revalidated. Express's ETag turns an
  // unchanged answer into a bodiless 304.
  api.use((req, res, next) => {
    if (req.method === 'GET') res.setHeader('Cache-Control', 'private, no-cache');
    next();
  });
  api.use('/auth', authRouter);
  api.use('/google', googleCallbackRouter);
  // Everything registered below this line requires a signed-in user.
  api.use(requireAuth);
  api.use('/google', googleRouter);
  api.use('/sync', syncRouter);
  api.use('/stats', statsRouter);
  api.use('/categories', categoriesRouter);
  api.use('/dashboard', dashboardRouter);
  api.use('/overview', overviewRouter);
  api.use('/accounts', accountsRouter);
  api.use(dataRouter);
  api.use(() => {
    throw notFound('No such API route.');
  });

  app.use('/api', api);
  app.use(errorHandler);
  return app;
}
