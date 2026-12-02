// §13 — permissões do módulo products (RF-15: member apenas visualiza; importação CSV só owner/admin).
import type { RolePermissions } from '../../core/permissions.js';

export const productsPermissions = {
  owner: [
    'products:read',
    'products:create',
    'products:update',
    'products:delete',
    'products:import',
  ],
  admin: [
    'products:read',
    'products:create',
    'products:update',
    'products:delete',
    'products:import',
  ],
  member: ['products:read'],
} satisfies RolePermissions;
