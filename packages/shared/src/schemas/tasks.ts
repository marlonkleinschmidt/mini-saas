import { z } from 'zod';

import { listQuerySchema } from './pagination.js';

// §12.11 — tarefas em segundo plano (os disparos entram na Sprint 10).
export const TASK_TYPES = [
  'report.products_pdf',
  'import.products_csv',
  'ai.catalog_summary',
] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const TASK_STATUSES = ['queued', 'running', 'completed', 'failed'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

// §14.12 — GET /api/tasks?status&type&page&pageSize (sempre do próprio usuário).
export const taskListQuerySchema = listQuerySchema
  .pick({ page: true, pageSize: true })
  .extend({
    status: z.enum(TASK_STATUSES).optional(),
    type: z.enum(TASK_TYPES).optional(),
  })
  .strict();

export type TaskListQuery = z.infer<typeof taskListQuerySchema>;
