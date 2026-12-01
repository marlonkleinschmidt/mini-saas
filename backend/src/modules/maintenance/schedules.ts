// §15.4 — Job Schedulers aplicados pelo serviço `scheduler` (horários em America/Sao_Paulo). Ids que
// saírem desta lista são removidos do Redis no próximo deploy. Só dados estáticos aqui: o scheduler não importa processadores.
import { JOB_NAMES, type MaintenanceJobData } from '@mini-saas/shared';

export interface MaintenanceSchedule {
  id: string;
  pattern: string;
  jobName: string;
}

export const SCHEDULE_TIME_ZONE = 'America/Sao_Paulo';

export const MAINTENANCE_SCHEDULES: readonly MaintenanceSchedule[] = [
  { id: 'tokens-cleanup', pattern: '15 * * * *', jobName: JOB_NAMES.tokensCleanup },
  { id: 'media-orphans-cleanup', pattern: '30 3 * * *', jobName: JOB_NAMES.mediaOrphansCleanup },
  { id: 'tasks-prune', pattern: '0 4 * * *', jobName: JOB_NAMES.tasksPrune },
  { id: 'chat-stuck-recovery', pattern: '*/5 * * * *', jobName: JOB_NAMES.chatStuckRecovery },
];

export const scheduleJobData = (schedule: MaintenanceSchedule): MaintenanceJobData => ({
  platform: true,
  requestId: 'scheduler',
  idempotencyKey: schedule.id,
});
