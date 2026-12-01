// §13 — tarefas próprias: todos os papéis (superadmin sem tenant recebe lista vazia). "Só as
// próprias" é regra de instância no service.
import type { RolePermissions } from '../../core/permissions.js';

export const tasksPermissions = {
  owner: ['tasks:own'],
  admin: ['tasks:own'],
  member: ['tasks:own'],
  superadmin: ['tasks:own'],
} satisfies RolePermissions;
