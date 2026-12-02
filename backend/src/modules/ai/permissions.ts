// §13 — resumo do catálogo por IA: owner e admin (o chat é `chat:use`, no módulo chat).
import type { RolePermissions } from '../../core/permissions.js';

export const aiPermissions = {
  owner: ['ai:catalog_summary'],
  admin: ['ai:catalog_summary'],
} satisfies RolePermissions;
