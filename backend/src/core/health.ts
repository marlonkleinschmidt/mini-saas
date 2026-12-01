// §14.3 — health checks públicos, montados antes do host check, CSRF e rate limit (§11.6).
import { Router } from 'express';

import { pingMongo } from './mongo.js';
import { getRedisCache, getRedisQueue, pingRedis } from './redis.js';
import { isShuttingDown } from './shutdown.js';

type DependencyStatus = 'up' | 'down';

const check = async (probe: () => Promise<void>): Promise<DependencyStatus> => {
  try {
    await probe();
    return 'up';
  } catch {
    return 'down';
  }
};

export const healthRouter = Router();

// Sem I/O: só indica que o processo responde (e não está encerrando).
healthRouter.get('/api/health', (_req, res) => {
  if (isShuttingDown()) {
    res.status(503).json({ status: 'shutting_down' });
    return;
  }
  res.status(200).json({ status: 'ok' });
});

healthRouter.get('/api/health/ready', async (_req, res) => {
  const [mongo, redisQueue, redisCache] = await Promise.all([
    check(pingMongo),
    check(() => pingRedis(getRedisQueue())),
    check(() => pingRedis(getRedisCache())),
  ]);
  const ready = !isShuttingDown() && [mongo, redisQueue, redisCache].every((s) => s === 'up');
  res
    .status(ready ? 200 : 503)
    .json({ status: ready ? 'ok' : 'error', mongo, redisQueue, redisCache });
});
