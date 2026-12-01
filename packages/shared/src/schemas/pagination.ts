import { z } from 'zod';

// §14.2 — query comum das listagens. Cada recurso estende com filtros próprios e aplica `.strict()`;
// o `sort` é conferido contra a allowlist do recurso no backend (`buildSort`).
export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z
    .string()
    .regex(/^-?[A-Za-z][A-Za-z0-9_.]*$/, 'Ordenação inválida.')
    .optional(),
  q: z.string().trim().min(1).max(100).optional(),
});

export type ListQuery = z.infer<typeof listQuerySchema>;
