// Entry do worker (§15.6). Bootstrap de conexões e shutdown; os Workers BullMQ de cada fila
// são registrados a partir da Sprint 3.
import { logger } from './core/logger.js';
import { connectMongo, disconnectMongo } from './core/mongo.js';
import { closeRedis, getRedisCache, getRedisQueue, pingRedis } from './core/redis.js';
import { handleShutdownSignals } from './core/shutdown.js';

async function main(): Promise<void> {
  await connectMongo();
  await Promise.all([pingRedis(getRedisQueue()), pingRedis(getRedisCache())]);

  handleShutdownSignals(async () => {
    await closeRedis();
    await disconnectMongo();
  });

  logger.info('worker pronto');
}

main().catch((err: unknown) => {
  logger.fatal({ err }, 'falha ao iniciar o worker');
  process.exit(1);
});
