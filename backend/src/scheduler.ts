// Entry do scheduler (§15.4): só conecta ao redis_queue, aplica os Job Schedulers com
// `upsertJobScheduler` (reaplicados a cada deploy) e remove os que saíram do código. Permanece vivo
// para o healthcheck. Nunca instancia Workers.
import { logger } from './core/logger.js';
import { getQueue, closeQueues } from './core/queues.js';
import { closeRedis, getRedisQueue, pingRedis } from './core/redis.js';
import { handleShutdownSignals } from './core/shutdown.js';
import {
  MAINTENANCE_SCHEDULES,
  SCHEDULE_TIME_ZONE,
  scheduleJobData,
} from './modules/maintenance/schedules.js';

async function applySchedules(): Promise<void> {
  const queue = getQueue('maintenance');
  for (const schedule of MAINTENANCE_SCHEDULES) {
    await queue.upsertJobScheduler(
      schedule.id,
      { pattern: schedule.pattern, tz: SCHEDULE_TIME_ZONE },
      { name: schedule.jobName, data: scheduleJobData(schedule) },
    );
  }

  const known = new Set(MAINTENANCE_SCHEDULES.map((schedule) => schedule.id));
  const existing = await queue.getJobSchedulers();
  const removed: string[] = [];
  for (const scheduler of existing) {
    if (known.has(scheduler.key)) continue;
    await queue.removeJobScheduler(scheduler.key);
    removed.push(scheduler.key);
  }
  logger.info({ applied: [...known], removed }, 'agendamentos aplicados');
}

async function main(): Promise<void> {
  await pingRedis(getRedisQueue());

  handleShutdownSignals(async () => {
    await closeQueues();
    await closeRedis();
  });

  await applySchedules();
  logger.info('scheduler pronto');
}

main().catch((err: unknown) => {
  logger.fatal({ err }, 'falha ao iniciar o scheduler');
  process.exit(1);
});
