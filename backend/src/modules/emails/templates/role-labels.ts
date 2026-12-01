import type { TenantRole } from '@mini-saas/shared';

// Nomes dos papéis exibidos nos emails (pt-BR).
const ROLE_LABELS: Record<TenantRole, string> = {
  owner: 'proprietário(a)',
  admin: 'administrador(a)',
  member: 'membro',
};

export const roleLabel = (role: TenantRole): string => ROLE_LABELS[role];
