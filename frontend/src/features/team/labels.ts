import type { BadgeVariant } from '../../components/ui';
import type { InvitationStatus, UserStatus } from '@mini-saas/shared';

export const USER_STATUS: Record<UserStatus, { label: string; variant: BadgeVariant }> = {
  active: { label: 'Ativo', variant: 'brand' },
  disabled: { label: 'Desativado', variant: 'neutral' },
};

export const INVITATION_STATUS: Record<InvitationStatus, { label: string; variant: BadgeVariant }> =
  {
    pending: { label: 'Pendente', variant: 'warning' },
    accepted: { label: 'Aceito', variant: 'brand' },
    revoked: { label: 'Revogado', variant: 'neutral' },
    expired: { label: 'Expirado', variant: 'danger' },
  };
