// §14.5 — /api/tenant (empresa da sessão).
import { api } from '../../../lib/api';

import type { TenantDetailsDTO, TenantDTO, UpdateTenantInput } from '@mini-saas/shared';

export async function getTenant(): Promise<TenantDetailsDTO> {
  const response = await api.get<{ data: TenantDetailsDTO }>('/tenant');
  return response.data.data;
}

export async function updateTenant(input: UpdateTenantInput): Promise<TenantDTO> {
  const response = await api.patch<{ data: TenantDTO }>('/tenant', input);
  return response.data.data;
}
