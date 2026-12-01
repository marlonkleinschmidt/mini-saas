import { QueryClient } from '@tanstack/react-query';

import { ApiError } from './api';

// §21.4 — staleTime padrão 30 s (features ajustam: produtos 5 min), 1 nova tentativa e nunca para
// erros 4xx; foco na janela só refaz notificações/tarefas (configurado nessas queries).
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
        return failureCount < 1;
      },
    },
    mutations: { retry: false },
  },
});
