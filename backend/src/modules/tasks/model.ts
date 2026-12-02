// §12.11 — background_tasks (coleção de tenant): tarefas em segundo plano disparadas por um usuário.
// A api cria a task (`queued`) e enfileira o job; o `createProcessor` do worker atualiza status,
// progresso e resultado (§15.5).
import {
  TASK_STATUSES,
  TASK_TYPES,
  type ImportStatsDTO,
  type TaskStatus,
  type TaskType,
} from '@mini-saas/shared';
import { model, Schema, type HydratedDocument, type Types } from 'mongoose';

import { createTenantSchema } from '../../base/mongoose/base-schema.js';

export interface TaskResult {
  mediaFileId?: Types.ObjectId;
  summary?: string;
  /** Importação CSV (§20.2): até 100 erros detalhados. */
  stats?: ImportStatsDTO;
}

export interface TaskError {
  code: string;
  message: string;
}

export interface BackgroundTask {
  tenantId: Types.ObjectId;
  userId: Types.ObjectId;
  type: TaskType;
  status: TaskStatus;
  progress: number;
  queue: string;
  jobId: string;
  idempotencyKey: string;
  input: Record<string, unknown>;
  result: TaskResult | null;
  error: TaskError | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  attempts: number;
  createdAt: Date;
  updatedAt: Date;
}

export type BackgroundTaskDocument = HydratedDocument<BackgroundTask>;

const taskSchema = createTenantSchema<BackgroundTask>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    type: { type: String, enum: TASK_TYPES, required: true, immutable: true },
    status: { type: String, enum: TASK_STATUSES, default: 'queued', required: true },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    queue: { type: String, required: true },
    jobId: { type: String, required: true },
    idempotencyKey: { type: String, required: true, immutable: true },
    input: { type: Schema.Types.Mixed, default: {} },
    result: {
      type: new Schema<TaskResult>(
        {
          mediaFileId: { type: Schema.Types.ObjectId, ref: 'MediaFile' },
          summary: { type: String, maxlength: 20_000 },
          stats: { type: Schema.Types.Mixed },
        },
        { _id: false, strict: 'throw' },
      ),
      default: null,
    },
    error: {
      type: new Schema<TaskError>(
        { code: { type: String, required: true }, message: { type: String, required: true } },
        { _id: false, strict: 'throw' },
      ),
      default: null,
    },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
    attempts: { type: Number, default: 0, min: 0 },
  },
  { collection: 'background_tasks' },
);

taskSchema.index({ tenantId: 1, idempotencyKey: 1 }, { unique: true });
taskSchema.index({ tenantId: 1, userId: 1, createdAt: -1, _id: -1 });
// tasks.prune (todos os tenants).
taskSchema.index({ status: 1, finishedAt: 1 });

export const BackgroundTaskModel = model<BackgroundTask>('BackgroundTask', taskSchema);
