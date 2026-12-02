// §13 — RBAC. Cada módulo declara o mapeamento papel → permissões no seu `permissions.ts`; este
// registro junta todos e é a única fonte do `authorize()` e do `GET /api/auth/me`.
import { aiPermissions } from '../modules/ai/permissions.js';
import { chatPermissions } from '../modules/chat/permissions.js';
import { invitationsPermissions } from '../modules/invitations/permissions.js';
import { mediaPermissions } from '../modules/media/permissions.js';
import { notificationsPermissions } from '../modules/notifications/permissions.js';
import { platformPermissions } from '../modules/platform/permissions.js';
import { productsPermissions } from '../modules/products/permissions.js';
import { reportsPermissions } from '../modules/reports/permissions.js';
import { tasksPermissions } from '../modules/tasks/permissions.js';
import { tenantsPermissions } from '../modules/tenants/permissions.js';
import { usersPermissions } from '../modules/users/permissions.js';

import type { Permission, PlatformRole, TenantRole } from '@mini-saas/shared';

export type RolePermissions = Partial<Record<TenantRole | PlatformRole, readonly Permission[]>>;

const MODULE_PERMISSIONS: readonly RolePermissions[] = [
  aiPermissions,
  chatPermissions,
  invitationsPermissions,
  mediaPermissions,
  notificationsPermissions,
  platformPermissions,
  productsPermissions,
  reportsPermissions,
  tasksPermissions,
  tenantsPermissions,
  usersPermissions,
];

const byRole = new Map<TenantRole | PlatformRole, ReadonlySet<Permission>>();
for (const mapping of MODULE_PERMISSIONS) {
  for (const [role, permissions] of Object.entries(mapping) as [
    TenantRole | PlatformRole,
    readonly Permission[],
  ][]) {
    byRole.set(role, new Set([...(byRole.get(role) ?? []), ...permissions]));
  }
}

export interface PermissionSubject {
  role: TenantRole | null;
  platformRole: PlatformRole | null;
}

/** Permissões efetivas: as do papel no tenant somadas às do papel de plataforma. */
export function permissionsFor({ role, platformRole }: PermissionSubject): Permission[] {
  const permissions = new Set<Permission>();
  for (const key of [role, platformRole]) {
    if (key) byRole.get(key)?.forEach((permission) => permissions.add(permission));
  }
  return [...permissions].sort();
}

export function hasPermission(subject: PermissionSubject, permission: Permission): boolean {
  return [subject.role, subject.platformRole].some(
    (key) => key !== null && (byRole.get(key)?.has(permission) ?? false),
  );
}
