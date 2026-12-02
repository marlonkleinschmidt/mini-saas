import { z } from 'zod';

import { listQuerySchema } from './pagination.js';
import { PRODUCT_STATUSES, productCategorySchema } from './products.js';

// §12.11 — tarefas em segundo plano.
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

// §14.12 / §20.1 — POST /api/reports/products-pdf: filtros do catálogo no relatório.
export const productsPdfReportSchema = z
  .object({
    category: productCategorySchema.optional(),
    status: z.enum(PRODUCT_STATUSES).optional(),
    q: z.string().trim().min(1).max(100).optional(),
  })
  .strict();

// §14.12 / §17.5 — POST /api/ai/catalog-summary.
export const catalogSummarySchema = z
  .object({ category: productCategorySchema.optional() })
  .strict();

export type ProductsPdfReportInput = z.infer<typeof productsPdfReportSchema>;
export type CatalogSummaryInput = z.infer<typeof catalogSummarySchema>;
