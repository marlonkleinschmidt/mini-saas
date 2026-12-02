import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { platformKeys } from '../api/keys';
import { getPlatformStats, listTenants, updateTenantStatus } from '../api/platform';

import type { PlatformTenantListQuery, TenantStatus } from '@mini-saas/shared';

export function usePlatformTenants(query: Partial<PlatformTenantListQuery>) {
  return useQuery({
    queryKey: platformKeys.tenantList(query),
    queryFn: () => listTenants(query),
    placeholderData: keepPreviousData,
  });
}

export function usePlatformStats() {
  return useQuery({
    queryKey: platformKeys.stats(),
    queryFn: getPlatformStats,
    refetchOnWindowFocus: true,
  });
}

export function useUpdateTenantStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: TenantStatus }) =>
      updateTenantStatus(id, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: platformKeys.all }),
  });
}
