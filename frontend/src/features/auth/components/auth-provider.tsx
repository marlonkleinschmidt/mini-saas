import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';

import { onSessionExpired } from '../../../lib/api';
import { authKeys } from '../api/keys';
import { useMe } from '../hooks/use-me';

import type { MeDTO, Permission } from '@mini-saas/shared';

interface AuthContextValue {
  me: MeDTO | null;
  isLoading: boolean;
  error: Error | null;
  retry: () => void;
  /** Só esconde/desabilita na UI; a autorização real é do backend (§21.1). */
  can: (permission: Permission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { data, isPending, error, refetch } = useMe();

  // Refresh falhou em qualquer requisição: a sessão acabou e os guards levam para /entrar.
  useEffect(
    () =>
      onSessionExpired(() => {
        queryClient.setQueryData(authKeys.me(), null);
      }),
    [queryClient],
  );

  const value = useMemo<AuthContextValue>(() => {
    const permissions = new Set(data?.permissions ?? []);
    return {
      me: data ?? null,
      isLoading: isPending,
      error,
      retry: () => void refetch(),
      can: (permission) => permissions.has(permission),
    };
  }, [data, isPending, error, refetch]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth deve ser usado dentro de <AuthProvider>.');
  return context;
}
