import { z } from 'zod';

// §12.1 — nome da empresa (tenant).
export const tenantNameSchema = z
  .string()
  .trim()
  .min(2, 'Use ao menos 2 caracteres.')
  .max(120, 'Use no máximo 120 caracteres.');

// §14.5 — PATCH /api/tenant.
export const updateTenantSchema = z.object({ name: tenantNameSchema }).strict();
export type UpdateTenantInput = z.infer<typeof updateTenantSchema>;
