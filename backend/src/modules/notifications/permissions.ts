// §13 — notificações próprias: todos os papéis (inclusive superadmin, que não tem tenant e recebe
// lista vazia). "Só as próprias" é regra de instância no service.
import type { RolePermissions } from '../../core/permissions.js';

export const notificationsPermissions = {
  owner: ['notifications:own'],
  admin: ['notifications:own'],
  member: ['notifications:own'],
  superadmin: ['notifications:own'],
} satisfies RolePermissions;
