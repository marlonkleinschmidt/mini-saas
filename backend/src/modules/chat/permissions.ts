// §13 — chat com o agente: todos os papéis do tenant (o superadmin não acessa dados de domínio).
// "Só as próprias conversas" é regra de instância no service.
import type { RolePermissions } from '../../core/permissions.js';

export const chatPermissions = {
  owner: ['chat:use'],
  admin: ['chat:use'],
  member: ['chat:use'],
} satisfies RolePermissions;
