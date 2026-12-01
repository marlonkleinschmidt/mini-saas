import { QueryClientProvider } from '@tanstack/react-query';

import { Toaster } from '../components/ui';
import { AuthProvider } from '../features/auth/components/auth-provider';
import { queryClient } from '../lib/query-client';

import type { ReactNode } from 'react';

// §8 — QueryClient, Auth e Toaster (o Socket entra na Sprint 7).
export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        {children}
        <Toaster />
      </AuthProvider>
    </QueryClientProvider>
  );
}
