import { z } from 'zod';

import { TENANT_STATUSES } from '../constants/roles.js';

import { listQuerySchema } from './pagination.js';

// §14.13 — GET /api/platform/tenants. `q` busca por nome ou identificador (slug); `sort` aceita
// apenas PLATFORM_TENANT_SORT_FIELDS (prefixo `-` = decrescente), conferido no backend.
export const PLATFORM_TENANT_SORT_FIELDS = ['name', 'createdAt'] as const;

export const platformTenantListQuerySchema = listQuerySchema
  .extend({ status: z.enum(TENANT_STATUSES).optional() })
  .strict();

// §14.13 — PATCH /api/platform/tenants/:id/status.
export const updateTenantStatusSchema = z.object({ status: z.enum(TENANT_STATUSES) }).strict();

export type PlatformTenantListQuery = z.infer<typeof platformTenantListQuerySchema>;
export type UpdateTenantStatusInput = z.infer<typeof updateTenantStatusSchema>;
