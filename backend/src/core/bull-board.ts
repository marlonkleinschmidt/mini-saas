// §15.7 / §11.5 — Bull Board em /admin/queues, só para superadmin (`platform:queues`). Isento do
// CSRF double-submit: a proteção é o cookie SameSite=Lax + `authorize` + Origin/Referer das mutações
// conferidos contra APP_URL. Sem acesso: navegação HTML vai para /entrar; chamadas JSON recebem 403.
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import { QUEUE_NAMES } from '@mini-saas/shared';
import { Router, type ErrorRequestHandler, type RequestHandler } from 'express';

import { AppError, ForbiddenError } from '../base/errors/index.js';

import { config } from './config.js';
import { authenticate } from './middlewares/authenticate.js';
import { authorize } from './middlewares/authorize.js';
import { rateLimits } from './middlewares/rate-limit.js';
import { getQueue } from './queues.js';

export const BULL_BOARD_PATH = '/admin/queues';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const appOrigin = new URL(config.APP_URL).origin;

/** Mutações (retry, remove, pause...) só a partir da própria aplicação. */
const sameOriginMutations: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();
  const source = req.get('origin') ?? req.get('referer');
  let origin: string | null = null;
  try {
    origin = source ? new URL(source).origin : null;
  } catch {
    origin = null;
  }
  if (origin !== appOrigin) throw new ForbiddenError();
  next();
};

const redirectHtmlToLogin: ErrorRequestHandler = (err: unknown, req, res, next) => {
  const denied = err instanceof AppError && (err.status === 401 || err.status === 403);
  if (denied && req.method === 'GET' && req.accepts(['json', 'html']) === 'html') {
    res.redirect(303, `/entrar?next=${encodeURIComponent(BULL_BOARD_PATH)}`);
    return;
  }
  next(err);
};

export function createBullBoardRouter(): Router {
  const serverAdapter = new ExpressAdapter();
  serverAdapter.setBasePath(BULL_BOARD_PATH);
  createBullBoard({
    queues: QUEUE_NAMES.map((name) => new BullMQAdapter(getQueue(name))),
    serverAdapter,
    options: { uiConfig: { boardTitle: 'Mini SaaS — filas' } },
  });

  const router = Router();
  router.use(authenticate, rateLimits.authenticated, authorize('platform:queues'));
  router.use(sameOriginMutations);
  router.use(serverAdapter.getRouter() as Router);
  router.use(redirectHtmlToLogin);
  return router;
}
