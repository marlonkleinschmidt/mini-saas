import type { BadgeVariant } from '../../components/ui';
import type { TenantStatus } from '@mini-saas/shared';

export const TENANT_STATUS: Record<TenantStatus, { label: string; variant: BadgeVariant }> = {
  active: { label: 'Ativa', variant: 'brand' },
  suspended: { label: 'Suspensa', variant: 'danger' },
};
