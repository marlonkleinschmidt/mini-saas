import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { authKeys } from '../../auth/api/keys';
import { tenantKeys } from '../api/keys';
import { getTenant, updateTenant } from '../api/tenant';

import type { MeDTO, TenantDetailsDTO } from '@mini-saas/shared';

export function useTenant() {
  return useQuery({ queryKey: tenantKeys.detail(), queryFn: getTenant });
}

/** O nome da empresa também aparece na topbar (cache de `/auth/me`). */
export function useUpdateTenant() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateTenant,
    onSuccess: (tenant) => {
      queryClient.setQueryData<TenantDetailsDTO>(tenantKeys.detail(), (current) =>
        current ? { ...current, ...tenant } : current,
      );
      queryClient.setQueryData<MeDTO | null>(authKeys.me(), (me) => (me ? { ...me, tenant } : me));
    },
  });
}
