import { z } from 'zod';

import { TENANT_ROLES, USER_STATUSES } from '../constants/roles.js';

import { listQuerySchema } from './pagination.js';

// §14.6 — equipe. `q` busca por nome ou email; `sort` aceita apenas USER_SORT_FIELDS (prefixo `-`
// = decrescente), conferido no backend.
export const USER_SORT_FIELDS = ['name', 'createdAt', 'lastLoginAt'] as const;

export const userListQuerySchema = listQuerySchema
  .extend({
    role: z.enum(TENANT_ROLES).optional(),
    status: z.enum(USER_STATUSES).optional(),
  })
  .strict();

export const updateUserRoleSchema = z.object({ role: z.enum(TENANT_ROLES) }).strict();

export const updateUserStatusSchema = z.object({ status: z.enum(USER_STATUSES) }).strict();

export type UserListQuery = z.infer<typeof userListQuerySchema>;
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
