// §13 — permissões do módulo tenants.
import type { RolePermissions } from '../../core/permissions.js';

export const tenantsPermissions = {
  owner: ['tenant:read', 'tenant:update'],
  admin: ['tenant:read'],
  member: ['tenant:read'],
} satisfies RolePermissions;
