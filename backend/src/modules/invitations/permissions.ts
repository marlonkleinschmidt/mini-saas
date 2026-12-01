// §13 — permissões do módulo invitations. "Admin só convida/gerencia convites de member" é regra de
// instância no service.
import type { RolePermissions } from '../../core/permissions.js';

export const invitationsPermissions = {
  owner: ['invitations:manage'],
  admin: ['invitations:manage'],
} satisfies RolePermissions;
