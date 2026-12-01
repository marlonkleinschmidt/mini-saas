// §21.4 / §16 — conexão Socket.IO (mesma origem, cookie httpOnly no handshake). Conecta só depois de
// autenticar (o `SocketProvider` chama `connectSocket`); prefere WebSocket e reconecta com backoff
// exponencial. Handshake recusado por sessão expirada → um refresh e nova tentativa.
import { io, type Socket } from 'socket.io-client';

import { renewSession } from './api';

import type { ServerToClientEvents } from '@mini-saas/shared';

export type AppSocket = Socket<ServerToClientEvents, Record<string, never>>;

let socket: AppSocket | null = null;
let renewing = false;
let lastRenewAt = 0;
// Evita laço de refresh se o handshake continuar recusado logo após renovar.
const RENEW_COOLDOWN_MS = 30_000;

/** Instância única (criada sem conectar). */
export function getSocket(): AppSocket {
  if (socket) return socket;
  const instance: AppSocket = io({
    path: import.meta.env.VITE_SOCKET_PATH ?? '/socket.io',
    withCredentials: true,
    transports: ['websocket', 'polling'],
    autoConnect: false,
    reconnectionDelay: 1_000,
    reconnectionDelayMax: 30_000,
  });

  // Erro do middleware de autenticação não reconecta sozinho: renova a sessão e tenta de novo.
  instance.on('connect_error', (error) => {
    if (error.message !== 'UNAUTHENTICATED' || renewing) return;
    if (Date.now() - lastRenewAt < RENEW_COOLDOWN_MS) return;
    renewing = true;
    lastRenewAt = Date.now();
    void renewSession()
      .then((renewed) => {
        if (renewed) instance.connect();
      })
      .finally(() => {
        renewing = false;
      });
  });

  socket = instance;
  return instance;
}

export function connectSocket(): AppSocket {
  const instance = getSocket();
  if (!instance.connected) instance.connect();
  return instance;
}

export function disconnectSocket(): void {
  socket?.disconnect();
}
