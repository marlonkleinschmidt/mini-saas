// §14.12 / §6.3 / §15.5 — tarefas em segundo plano. A api cria a task e enfileira o job (`start`);
// o worker atualiza o ciclo de vida pelo `createProcessor` (`markRunning`, `setProgress`,
// `complete`, `fail`), que também notifica o usuário. Regra de instância: cada usuário só vê as
// próprias tarefas (id de outro usuário/tenant → 404).
import { createHash } from 'node:crypto';

import mongoose from 'mongoose';

import { getContext } from '../../base/context/tenant-context.js';
import { AppError, NotFoundError, TenantContextError } from '../../base/errors/index.js';
import { publishEvent } from '../../base/events/publisher.js';
import { paginate } from '../../base/pagination/index.js';
import { logger } from '../../core/logger.js';
import { getQueue } from '../../core/queues.js';
import { notificationsService } from '../notifications/service.js';

import { TASK_LABELS } from './labels.js';
import { BackgroundTaskModel, type BackgroundTaskDocument, type TaskResult } from './model.js';

import type { AuthContext } from '../../core/middlewares/authenticate.js';
import type {
  BaseJobData,
  Paginated,
  QueueName,
  TaskDTO,
  TaskErrorDTO,
  TaskListQuery,
  TaskResultDTO,
  TaskType,
} from '@mini-saas/shared';

const IDEMPOTENCY_WINDOW_MS = 60_000;

export function toTaskDTO(task: BackgroundTaskDocument): TaskDTO {
  const result: TaskResultDTO | null = task.result
    ? {
        ...(task.result.mediaFileId && { mediaFileId: task.result.mediaFileId.toString() }),
        ...(task.result.summary !== undefined && { summary: task.result.summary }),
        ...(task.result.stats && {
          stats: {
            ...task.result.stats,
            errors: task.result.stats.errors.map(({ line, message }) => ({ line, message })),
          },
        }),
      }
    : null;
  return {
    id: task._id.toString(),
    type: task.type,
    status: task.status,
    progress: task.progress,
    result,
    error: task.error ? { code: task.error.code, message: task.error.message } : null,
    createdAt: task.createdAt.toISOString(),
    finishedAt: task.finishedAt?.toISOString() ?? null,
  };
}

/** JSON com chaves ordenadas: o mesmo filtro em outra ordem gera a mesma chave. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

const isDuplicateKey = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000;

export interface StartTaskOptions<TPayload extends object> {
  type: TaskType;
  queue: QueueName;
  jobName: string;
  /** Entrada normalizada (filtros, fileId): persistida na task e usada na idempotência. */
  input: Record<string, unknown>;
  /**
   * O que identifica o "mesmo disparo" quando difere de `input` (ex.: o sha256 do CSV, já que cada
   * envio do arquivo gera um `fileId` novo).
   */
  idempotencyInput?: Record<string, unknown>;
  /** Campos do payload além de `BaseJobData`. */
  payload: TPayload;
}

const emptyPage = (query: TaskListQuery): Paginated<TaskDTO> => ({
  data: [],
  meta: { page: query.page, pageSize: query.pageSize, total: 0, totalPages: 0 },
});

class TasksService {
  async list(auth: AuthContext, query: TaskListQuery): Promise<Paginated<TaskDTO>> {
    // Superadmin sem tenant não dispara tarefas de domínio (§13).
    if (!auth.tenantId) return emptyPage(query);
    const page = await paginate(
      BackgroundTaskModel,
      {
        userId: auth.userId,
        ...(query.status && { status: query.status }),
        ...(query.type && { type: query.type }),
      },
      { page: query.page, pageSize: query.pageSize, sort: { createdAt: -1, _id: -1 } },
    );
    return { data: page.data.map(toTaskDTO), meta: page.meta };
  }

  async get(auth: AuthContext, id: string): Promise<TaskDTO> {
    if (!auth.tenantId) throw new NotFoundError();
    const task = await BackgroundTaskModel.findOne({ _id: id, userId: auth.userId });
    if (!task) throw new NotFoundError();
    return toTaskDTO(task);
  }

  /**
   * §6.3 / §14.12 — cria a task (`queued`) e enfileira o job com `jobId = taskId`. Idempotência:
   * `sha256(userId + type + JSON(input) + janela de 1 min)`; o mesmo disparo na janela devolve a
   * task existente sem enfileirar de novo.
   */
  async start<TPayload extends object>(
    auth: AuthContext,
    options: StartTaskOptions<TPayload>,
  ): Promise<TaskDTO> {
    const ctx = getContext();
    if (!auth.tenantId || !ctx) throw new TenantContextError('disparo de tarefa sem tenant');
    const window = Math.floor(Date.now() / IDEMPOTENCY_WINDOW_MS);
    const idempotencyKey = createHash('sha256')
      .update(
        `${auth.userId}:${options.type}:${stableJson(options.idempotencyInput ?? options.input)}:${window}`,
      )
      .digest('hex');

    const existing = await BackgroundTaskModel.findOne({ idempotencyKey });
    if (existing) return toTaskDTO(existing);

    const taskId = new mongoose.Types.ObjectId();
    let task: BackgroundTaskDocument;
    try {
      task = await BackgroundTaskModel.create({
        _id: taskId,
        userId: auth.userId,
        type: options.type,
        queue: options.queue,
        jobId: taskId.toString(),
        idempotencyKey,
        input: options.input,
      });
    } catch (err) {
      // Duas requisições simultâneas: a outra criou a task primeiro.
      const winner = isDuplicateKey(err)
        ? await BackgroundTaskModel.findOne({ idempotencyKey })
        : null;
      if (winner) return toTaskDTO(winner);
      throw err;
    }

    const data: BaseJobData & TPayload = {
      ...options.payload,
      tenantId: auth.tenantId,
      userId: auth.userId,
      requestId: ctx.requestId,
      taskId: taskId.toString(),
      idempotencyKey,
    };
    try {
      await getQueue(options.queue).add(options.jobName, data, { jobId: task.jobId });
    } catch (err) {
      logger.error({ err, taskId: task.jobId, queue: options.queue }, 'falha ao enfileirar tarefa');
      task.status = 'failed';
      task.finishedAt = new Date();
      task.error = { code: 'SERVICE_UNAVAILABLE', message: 'Não foi possível iniciar a tarefa.' };
      await task.save();
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Serviço temporariamente indisponível.');
    }
    return toTaskDTO(task);
  }

  // ----- ciclo de vida (worker, com o contexto do tenant restaurado pelo createProcessor) -----

  /** Task do job; `null` se não existir mais (ex.: removida pela limpeza). */
  findForJob(taskId: string): Promise<BackgroundTaskDocument | null> {
    return BackgroundTaskModel.findOne({ _id: taskId });
  }

  async markRunning(task: BackgroundTaskDocument, attempt: number): Promise<void> {
    task.status = 'running';
    task.startedAt ??= new Date();
    task.attempts = attempt;
    task.error = null;
    await task.save();
    await this.publish(task);
  }

  /**
   * Resultado parcial gravado antes da conclusão (ex.: o PDF já salvo em media): uma nova tentativa
   * depois de uma queda reaproveita o que já foi feito (§15.3).
   */
  async saveResult(task: BackgroundTaskDocument, result: TaskResult): Promise<void> {
    task.result = result;
    await task.save();
  }

  async setProgress(task: BackgroundTaskDocument, progress: number): Promise<void> {
    task.progress = Math.max(0, Math.min(100, Math.round(progress)));
    await task.save();
    await this.publish(task);
  }

  async complete(task: BackgroundTaskDocument, result: TaskResult | null): Promise<void> {
    task.status = 'completed';
    task.progress = 100;
    task.result = result;
    task.error = null;
    task.finishedAt = new Date();
    await task.save();
    await this.notify(task, 'task.completed');
    await this.publish(task);
  }

  async fail(task: BackgroundTaskDocument, error: TaskErrorDTO): Promise<void> {
    task.status = 'failed';
    task.error = error;
    task.finishedAt = new Date();
    await task.save();
    await this.notify(task, 'task.failed');
    await this.publish(task);
  }

  private async notify(task: BackgroundTaskDocument, type: 'task.completed' | 'task.failed') {
    const taskId = task._id.toString();
    await notificationsService.create({
      userId: task.userId.toString(),
      type,
      title: `${TASK_LABELS[task.type]}: ${type === 'task.completed' ? 'concluído' : 'falhou'}`,
      body:
        type === 'task.completed'
          ? 'Sua tarefa terminou. Clique para ver o resultado.'
          : (task.error?.message ?? 'Não foi possível concluir a tarefa.'),
      link: `/tarefas/${taskId}`,
      data: { taskId },
    });
  }

  private publish(task: BackgroundTaskDocument): Promise<void> {
    return publishEvent({ userId: task.userId.toString() }, 'task:updated', toTaskDTO(task));
  }
}

export const tasksService = new TasksService();
export type { TasksService };
