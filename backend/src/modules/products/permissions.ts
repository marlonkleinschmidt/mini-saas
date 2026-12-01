// §13 — permissões do módulo products (RF-15: member apenas visualiza). `products:import` entra com
// a importação CSV (Sprint 10).
import type { RolePermissions } from '../../core/permissions.js';

export const productsPermissions = {
  owner: ['products:read', 'products:create', 'products:update', 'products:delete'],
  admin: ['products:read', 'products:create', 'products:update', 'products:delete'],
  member: ['products:read'],
} satisfies RolePermissions;
