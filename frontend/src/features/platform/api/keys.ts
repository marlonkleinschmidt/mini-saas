import type { PlatformTenantListQuery } from '@mini-saas/shared';

// Query keys da plataforma (§21.4).
export const platformKeys = {
  all: ['platform'] as const,
  tenants: () => [...platformKeys.all, 'tenants'] as const,
  tenantList: (query: Partial<PlatformTenantListQuery>) =>
    [...platformKeys.tenants(), query] as const,
  stats: () => [...platformKeys.all, 'stats'] as const,
};
