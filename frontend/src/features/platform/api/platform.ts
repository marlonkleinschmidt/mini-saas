// §14.13 — operação da plataforma (superadmin).
import { api } from '../../../lib/api';

import type {
  Paginated,
  PlatformStatsDTO,
  PlatformTenantDTO,
  PlatformTenantListQuery,
  TenantStatus,
} from '@mini-saas/shared';

type Data<T> = { data: T };

export async function listTenants(
  query: Partial<PlatformTenantListQuery>,
): Promise<Paginated<PlatformTenantDTO>> {
  const response = await api.get<Paginated<PlatformTenantDTO>>('/platform/tenants', {
    params: query,
  });
  return response.data;
}

export async function updateTenantStatus(
  id: string,
  status: TenantStatus,
): Promise<PlatformTenantDTO> {
  const response = await api.patch<Data<PlatformTenantDTO>>(`/platform/tenants/${id}/status`, {
    status,
  });
  return response.data.data;
}

export async function getPlatformStats(): Promise<PlatformStatsDTO> {
  const response = await api.get<Data<PlatformStatsDTO>>('/platform/stats');
  return response.data.data;
}
