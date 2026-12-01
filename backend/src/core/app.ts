// createApp(): a ORDEM dos middlewares é normativa (§11.6). Rotas fechadas por padrão: tudo que
// não for registrado explicitamente cai no notFound.
import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';

import { getContext } from '../base/context/tenant-context.js';

import { BULL_BOARD_PATH, createBullBoardRouter } from './bull-board.js';
import { config } from './config.js';
import { healthRouter } from './health.js';
import { logger } from './logger.js';
import { corsMiddleware } from './middlewares/cors.js';
import { csrf } from './middlewares/csrf.js';
import { errorHandler } from './middlewares/error-handler.js';
import { hostCheck } from './middlewares/host-check.js';
import { notFound } from './middlewares/not-found.js';
import { requestContext } from './middlewares/request-context.js';
import { registerRoutes } from './routes.js';

export function createApp(): Express {
  const app = express();

  // 1. Proxy confiável (§11.7) e sem fingerprint do framework.
  app.set('trust proxy', config.TRUST_PROXY);
  app.disable('x-powered-by');

  // 2. requestId + ALS, depois o log HTTP (o mixin do logger injeta tenantId/userId do ALS).
  app.use(requestContext);
  app.use(
    pinoHttp({
      logger,
      genReqId: () => getContext()?.requestId ?? 'unknown',
      quietReqLogger: true,
      customLogLevel: (_req, res, err) => {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
      // Healthchecks a cada poucos segundos poluiriam o log.
      autoLogging: { ignore: (req) => req.url?.startsWith('/api/health') ?? false },
    }),
  );

  // 3. Health antes do host check, CSRF e rate limit.
  app.use(healthRouter);

  // 4. Host check.
  app.use(hostCheck);

  // 5. Cabeçalhos de segurança.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          connectSrc: ["'self'", 'wss:'],
          imgSrc: ["'self'", 'data:', 'https:'],
          frameAncestors: ["'none'"],
        },
      },
    }),
  );

  // 6. CORS restrito.
  app.use(corsMiddleware);

  // 7. Parsers.
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // 8. CSRF em todas as mutações.
  app.use(csrf);

  // 9. Rotas dos módulos (authenticate + authorize por rota; rate limits específicos).
  registerRoutes(app);

  // 10. Bull Board (superadmin).
  app.use(BULL_BOARD_PATH, createBullBoardRouter());

  // 11. Fallback e tratamento de erros.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
