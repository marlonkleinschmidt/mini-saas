// §13 — permissões de plataforma (somente superadmin): `platform:tenants` libera /api/platform/*
// (§14.13) e `platform:queues` o Bull Board (§15.7).
import type { RolePermissions } from '../../core/permissions.js';

export const platformPermissions = {
  superadmin: ['platform:tenants', 'platform:queues'],
} satisfies RolePermissions;
