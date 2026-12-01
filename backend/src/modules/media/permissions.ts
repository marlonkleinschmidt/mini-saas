// §13 — permissões do módulo media. Leitura de arquivo `private` (dono + owner/admin) e exclusão
// (dono ou owner/admin) são regras de instância no service.
import type { RolePermissions } from '../../core/permissions.js';

export const mediaPermissions = {
  owner: ['media:upload', 'media:read'],
  admin: ['media:upload', 'media:read'],
  member: ['media:read'],
} satisfies RolePermissions;
