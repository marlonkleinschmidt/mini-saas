import { useQuery } from '@tanstack/react-query';

import { getMe } from '../api/auth';
import { authKeys } from '../api/keys';

/** Sessão atual (`user`, `tenant`, `permissions`) ou `null` quando não autenticado. */
export function useMe() {
  return useQuery({
    queryKey: authKeys.me(),
    queryFn: getMe,
    staleTime: 5 * 60_000,
  });
}
