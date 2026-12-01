// §13 — chaves de permissão (o frontend usa para esconder/mostrar ações). O mapeamento
// papel → permissões fica no `permissions.ts` de cada módulo do backend.
export const PERMISSIONS = [
  'products:read',
  'products:create',
  'products:update',
  'products:delete',
  'products:import',
  'reports:products_pdf',
  'ai:catalog_summary',
  'chat:use',
  'media:upload',
  'media:read',
  'users:read',
  'users:update_role',
  'users:disable',
  'invitations:manage',
  'tenant:read',
  'tenant:update',
  'notifications:own',
  'tasks:own',
  'platform:tenants',
  'platform:queues',
] as const;

export type Permission = (typeof PERMISSIONS)[number];
