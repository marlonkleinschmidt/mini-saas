import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { ApiError } from '../../../lib/api';
import {
  acceptInvitation,
  changePassword,
  forgotPassword,
  getInvitationPreview,
  login,
  logout,
  logoutAll,
  register,
  resetPassword,
  updateProfile,
} from '../api/auth';
import { authKeys } from '../api/keys';

import type { MeDTO } from '@mini-saas/shared';

/** Remove o cache de domínio da sessão anterior (outro usuário/empresa pode entrar em seguida). */
function clearDomainCache(queryClient: QueryClient) {
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== authKeys.all[0] });
}

/** Sessão nova nos cookies: recarrega `/auth/me` (permissões) antes de navegar. */
async function startSession(queryClient: QueryClient) {
  clearDomainCache(queryClient);
  await queryClient.refetchQueries({ queryKey: authKeys.me() });
}

/** Sessão encerrada: os guards levam para /entrar. */
export function endSession(queryClient: QueryClient) {
  clearDomainCache(queryClient);
  queryClient.setQueryData(authKeys.me(), null);
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: login, onSuccess: () => startSession(queryClient) });
}

export function useRegister() {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: register, onSuccess: () => startSession(queryClient) });
}

export function useAcceptInvitation() {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: acceptInvitation, onSuccess: () => startSession(queryClient) });
}

/** Sem sessão no servidor (401) o resultado é o mesmo: a sessão local termina. */
async function ignoreUnauthenticated(request: () => Promise<void>) {
  try {
    await request();
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401)) throw error;
  }
}

export function useLogout() {
  return useMutation({ mutationFn: () => ignoreUnauthenticated(logout) });
}

/** Revoga todas as sessões, inclusive a atual (§14.4). */
export function useLogoutAll() {
  return useMutation({ mutationFn: () => ignoreUnauthenticated(logoutAll) });
}

export function useForgotPassword() {
  return useMutation({ mutationFn: forgotPassword });
}

export function useResetPassword() {
  return useMutation({ mutationFn: resetPassword });
}

export function useInvitationPreview(token: string | null) {
  return useQuery({
    queryKey: authKeys.invitation(token ?? ''),
    queryFn: () => getInvitationPreview(token ?? ''),
    enabled: Boolean(token),
    staleTime: Infinity,
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateProfile,
    onSuccess: (user) => {
      queryClient.setQueryData<MeDTO | null>(authKeys.me(), (me) => (me ? { ...me, user } : me));
    },
  });
}

export function useChangePassword() {
  return useMutation({ mutationFn: changePassword });
}
