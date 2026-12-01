// §13 — permissões do módulo users. Regras de instância (admin só desativa `member`, ninguém altera
// o próprio papel, último owner) ficam no service.
import type { RolePermissions } from '../../core/permissions.js';

export const usersPermissions = {
  owner: ['users:read', 'users:update_role', 'users:disable'],
  admin: ['users:read', 'users:disable'],
} satisfies RolePermissions;
