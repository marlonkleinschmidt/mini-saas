// §10.4 / §15.5 — padroniza os processadores do worker: valida o payload com Zod, restaura o
// contexto ALS (tenant/usuário/requestId vindos do payload validado, nunca de outra fonte), aplica a
// idempotência e, quando o job tem `taskId`, conduz o ciclo de vida da `background_tasks`:
// running → progresso (throttle 1 s) → completed/failed, com notificação e eventos em tempo real.
// Falhas intermediárias só geram log (o worker registra); a task falha apenas na última tentativa.
import { UnrecoverableError, type Job, type Processor } from 'bullmq';

import { logger } from '../../core/logger.js';
import { getRedisCache } from '../../core/redis.js';
import { tasksService } from '../../modules/tasks/service.js';
import { runWithContext, type RequestContext } from '../context/tenant-context.js';
import { AppError } from '../errors/index.js';

import type { BackgroundTaskDocument, TaskResult } from '../../modules/tasks/model.js';
import type { BaseJobData, TaskErrorDTO } from '@mini-saas/shared';
import type { z } from 'zod';

export interface ProcessorOptions<TData> {
  /**
   * `tenant`: o job opera dados de um tenant e exige `tenantId` (ou `platform: true`) no payload.
   * `any`: o tenant é opcional (ex.: emails, que não acessam dados de domínio).
   */
  scope: 'tenant' | 'any';
  /**
   * Idempotência por marcador no redis_cache: gravado após o sucesso do handler; se já existir,
   * o job é concluído sem executar de novo (ex.: `sent:{idempotencyKey}` dos emails, §15.3).
   */
  doneMarker?: { key: (data: TData) => string; ttlSeconds: number };
}

export interface ProcessorHelpers {
  /** Progresso 0–100: atualiza o job e a task e publica `task:updated` (no máximo 1×/s). */
  reportProgress: (progress: number) => Promise<void>;
  /** Abortado quando o BullMQ cancela o job (ex.: shutdown forçado); repassado a chamadas longas. */
  signal: AbortSignal | undefined;
  /** Resultado parcial salvo por uma tentativa anterior desta tarefa (`null` sem task ou sem resultado). */
  previousResult: TaskResult | null;
  /** Grava um resultado parcial na task (no-op em job sem task). */
  saveResult: (result: TaskResult) => Promise<void>;
}

/** O handler pode devolver o resultado da task (`result` da §12.11). */
export type ProcessorHandler<TData> = (
  data: TData,
  job: Job,
  helpers: ProcessorHelpers,
) => Promise<TaskResult | void>;

const PROGRESS_THROTTLE_MS = 1_000;
const GENERIC_FAILURE = 'Não foi possível concluir a tarefa. Tente novamente.';

async function hasMarker(key: string): Promise<boolean> {
  try {
    return (await getRedisCache().exists(key)) === 1;
  } catch (err) {
    // Sem o cache o job segue: a reexecução é o risco menor que perder o job.
    logger.warn({ err }, 'marcador de idempotência indisponível');
    return false;
  }
}

async function setMarker(key: string, ttlSeconds: number): Promise<void> {
  try {
    await getRedisCache().set(key, '1', 'EX', ttlSeconds);
  } catch (err) {
    logger.warn({ err }, 'falha ao gravar o marcador de idempotência');
  }
}

/** Esta execução é a última: UnrecoverableError ou tentativas esgotadas (§15.5). */
export const isFinalAttempt = (job: Job, err: unknown): boolean =>
  err instanceof UnrecoverableError || job.attemptsMade + 1 >= (job.opts.attempts ?? 1);

/**
 * Mensagem amigável (pt-BR) para o usuário: erros de aplicação e não retentáveis já trazem a
 * mensagem pensada para a UI; o resto vira mensagem genérica (o detalhe fica só no log).
 */
function toTaskError(err: unknown): TaskErrorDTO {
  if (err instanceof AppError) return { code: err.code, message: err.message };
  if (err instanceof UnrecoverableError) return { code: 'TASK_FAILED', message: err.message };
  return { code: 'TASK_FAILED', message: GENERIC_FAILURE };
}

function createProgressReporter(job: Job, task: BackgroundTaskDocument | null) {
  let lastPublishedAt = 0;
  return async (progress: number): Promise<void> => {
    await job.updateProgress(progress);
    const now = Date.now();
    if (!task || (now - lastPublishedAt < PROGRESS_THROTTLE_MS && progress < 100)) return;
    lastPublishedAt = now;
    await tasksService.setProgress(task, progress);
  };
}

export function createProcessor<TSchema extends z.ZodType<BaseJobData>>(
  schema: TSchema,
  handler: ProcessorHandler<z.output<TSchema>>,
  options: ProcessorOptions<z.output<TSchema>>,
): Processor {
  return async (job: Job, _token?: string, signal?: AbortSignal) => {
    const parsed = schema.safeParse(job.data);
    if (!parsed.success) {
      logger.error(
        { jobId: job.id, job: job.name, issues: parsed.error.issues.length },
        'payload de job inválido',
      );
      throw new UnrecoverableError('Payload do job inválido.');
    }
    const data = parsed.data;
    if (options.scope === 'tenant' && !data.tenantId && data.platform !== true) {
      throw new UnrecoverableError('Job de tenant sem tenantId.');
    }
    if (data.taskId && !data.tenantId) {
      throw new UnrecoverableError('Job de tarefa sem tenantId.');
    }

    const context: RequestContext = {
      requestId: data.requestId,
      ...(data.tenantId && { tenantId: data.tenantId }),
      ...(data.userId && { userId: data.userId }),
      ...(data.platform === true && { isPlatform: true }),
    };

    await runWithContext(context, async () => {
      const markerKey = options.doneMarker?.key(data);
      if (markerKey && (await hasMarker(markerKey))) {
        logger.info({ jobId: job.id, job: job.name }, 'job já processado; ignorado');
        return;
      }

      // Busca dentro do contexto: o plugin de tenant filtra pelo tenant do payload.
      const task = data.taskId ? await tasksService.findForJob(data.taskId) : null;
      if (data.taskId && !task) {
        logger.warn({ jobId: job.id, taskId: data.taskId }, 'tarefa do job não existe mais');
        return;
      }
      if (task?.status === 'completed') {
        logger.info({ jobId: job.id, job: job.name }, 'tarefa já concluída; ignorada');
        return;
      }
      if (task) await tasksService.markRunning(task, job.attemptsMade + 1);

      let result: TaskResult | void;
      try {
        result = await handler(data, job, {
          reportProgress: createProgressReporter(job, task),
          signal,
          previousResult: task?.result ?? null,
          saveResult: async (partial) => {
            if (task) await tasksService.saveResult(task, partial);
          },
        });
      } catch (err) {
        if (task && isFinalAttempt(job, err)) {
          try {
            await tasksService.fail(task, toTaskError(err));
          } catch (failErr) {
            logger.error({ err: failErr, taskId: data.taskId }, 'falha ao registrar a falha');
          }
        }
        throw err;
      }

      if (markerKey && options.doneMarker) {
        await setMarker(markerKey, options.doneMarker.ttlSeconds);
      }
      if (task) await tasksService.complete(task, result ?? null);
    });
  };
}
