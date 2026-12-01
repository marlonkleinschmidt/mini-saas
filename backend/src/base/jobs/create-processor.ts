// §10.4 / §15.5 — padroniza os processadores do worker: valida o payload com Zod, restaura o
// contexto ALS (tenant/usuário/requestId vindos do payload validado, nunca de outra fonte) e aplica
// a idempotência por marcador. Falhas de validação são definitivas (UnrecoverableError, sem retry).
// Tarefas (`background_tasks`), notificações e eventos em tempo real entram na Sprint 7.
import { UnrecoverableError, type Job, type Processor } from 'bullmq';

import { logger } from '../../core/logger.js';
import { getRedisCache } from '../../core/redis.js';
import { runWithContext, type RequestContext } from '../context/tenant-context.js';

import type { BaseJobData } from '@mini-saas/shared';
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

export function createProcessor<TSchema extends z.ZodType<BaseJobData>>(
  schema: TSchema,
  handler: (data: z.output<TSchema>, job: Job) => Promise<void>,
  options: ProcessorOptions<z.output<TSchema>>,
): Processor {
  return async (job: Job) => {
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
      await handler(data, job);
      if (markerKey && options.doneMarker)
        await setMarker(markerKey, options.doneMarker.ttlSeconds);
    });
  };
}
