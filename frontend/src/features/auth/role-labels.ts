import type { TenantRole } from '@mini-saas/shared';

// Rótulos em pt-BR dos papéis (D-02).
export const ROLE_LABELS: Record<TenantRole, string> = {
  owner: 'Proprietário',
  admin: 'Administrador',
  member: 'Membro',
};
