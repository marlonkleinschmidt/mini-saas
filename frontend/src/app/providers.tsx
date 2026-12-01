import { QueryClientProvider } from '@tanstack/react-query';

import { Toaster } from '../components/ui';
import { AuthProvider } from '../features/auth/components/auth-provider';
import { queryClient } from '../lib/query-client';

import { SocketProvider } from './socket-provider';

import type { ReactNode } from 'react';

// §8 — QueryClient, Auth, Socket e Toaster.
export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <SocketProvider>{children}</SocketProvider>
        <Toaster />
      </AuthProvider>
    </QueryClientProvider>
  );
}
