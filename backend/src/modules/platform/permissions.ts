// §13 — permissões de plataforma (somente superadmin). `platform:queues` libera o Bull Board
// (§15.7); `platform:tenants` entra com as rotas /api/platform/* (Sprint 11).
import type { RolePermissions } from '../../core/permissions.js';

export const platformPermissions = {
  superadmin: ['platform:queues'],
} satisfies RolePermissions;
