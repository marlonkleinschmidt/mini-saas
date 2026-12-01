// Entry do scheduler (§15.4): só conecta ao redis_queue e aplica os Job Schedulers (Sprint 7).
// Nunca instancia Workers.
import { logger } from './core/logger.js';
import { closeRedis, getRedisQueue, pingRedis } from './core/redis.js';
import { handleShutdownSignals } from './core/shutdown.js';

async function main(): Promise<void> {
  await pingRedis(getRedisQueue());

  handleShutdownSignals(closeRedis);

  logger.info('scheduler pronto');
}

main().catch((err: unknown) => {
  logger.fatal({ err }, 'falha ao iniciar o scheduler');
  process.exit(1);
});
