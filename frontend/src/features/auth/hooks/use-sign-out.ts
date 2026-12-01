import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';

import { toast } from '../../../components/ui';
import { errorMessage } from '../../../lib/form';

import { endSession, useLogout, useLogoutAll } from './use-auth-mutations';

/**
 * Sair (sessão atual) ou sair de todos os dispositivos: navega para /entrar antes de limpar a
 * sessão local, para os guards não guardarem a página atual em `?next=`.
 */
export function useSignOut() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const logout = useLogout();
  const logoutAll = useLogoutAll();

  async function finish(message: string) {
    await navigate('/entrar', { replace: true });
    endSession(queryClient);
    toast.success(message);
  }

  return {
    signOut: () =>
      logout.mutate(undefined, {
        onSuccess: () => void finish('Você saiu da sua conta.'),
        onError: (error) => toast.error('Não foi possível sair', errorMessage(error)),
      }),
    signOutEverywhere: (options?: { onSettled?: () => void }) =>
      logoutAll.mutate(undefined, {
        onSuccess: () => void finish('Você saiu de todos os dispositivos.'),
        onError: (error) => toast.error('Não foi possível sair', errorMessage(error)),
        onSettled: options?.onSettled,
      }),
    isSigningOut: logout.isPending,
    isSigningOutEverywhere: logoutAll.isPending,
  };
}
