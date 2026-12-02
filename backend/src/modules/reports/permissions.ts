// §13 — relatório PDF do catálogo: owner e admin.
import type { RolePermissions } from '../../core/permissions.js';

export const reportsPermissions = {
  owner: ['reports:products_pdf'],
  admin: ['reports:products_pdf'],
} satisfies RolePermissions;
