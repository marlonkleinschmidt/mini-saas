import { api, ApiError } from '../../../lib/api';

import type { MeDTO } from '@mini-saas/shared';

/** `GET /api/auth/me`; sem sessão válida (nem após o refresh) devolve `null`. */
export async function getMe(): Promise<MeDTO | null> {
  try {
    const response = await api.get<{ data: MeDTO }>('/auth/me');
    return response.data.data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}
