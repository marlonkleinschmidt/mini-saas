// §16 — Socket.IO no mesmo servidor HTTP da api.
// - Handshake: Origin/Host conferidos (o CORS não vale para WebSocket) e sessão pelo cookie do access
//   token (JWT + tokenVersion + status do usuário e do tenant). O servidor coloca o socket nas salas
//   `user:{id}` e `tenant:{id}`; o cliente nunca faz `join` (§10.5).
// - Bridge: worker/api publicam em `app:events` (redis_cache); cada réplica assina o canal e entrega
//   só aos sockets locais (`io.local`), então N réplicas não duplicam eventos (§16.1). O adapter
//   Redis mantém as salas coerentes entre réplicas.
// - A cada 15 min as sessões abertas são revalidadas; revogadas recebem `session:revoked` e caem.
//   Um `session:revoked` publicado no canal também desconecta os sockets das salas de destino.
import {
  APP_EVENTS_CHANNEL,
  SOCKET_EVENTS,
  type ServerToClientEvents,
  type SessionRevokedPayload,
} from '@mini-saas/shared';
import { createAdapter } from '@socket.io/redis-adapter';
import { Server, type Socket } from 'socket.io';

import { runWithContext } from '../base/context/tenant-context.js';
import { loadTenantSession, loadUserSession } from '../modules/auth/session-state.js';
import { verifyAccessToken } from '../modules/auth/tokens.js';

import { config, cookieNames } from './config.js';
import { logger } from './logger.js';
import { isOriginAllowed } from './middlewares/cors.js';
import { isHostAllowed } from './middlewares/host-check.js';
import { createRedisCacheConnection } from './redis.js';

import type { AppEventMessage } from '../base/events/publisher.js';
import type { Redis } from 'ioredis';
import type { IncomingMessage, Server as HttpServer } from 'node:http';

interface SocketData {
  userId: string;
  tenantId: string | null;
  tokenVersion: number;
}

type AppServer = Server<
  Record<string, never>,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;
type AppSocket = Socket<
  Record<string, never>,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

const REVALIDATE_INTERVAL_MS = 15 * 60_000;
const OBJECT_ID = /^[0-9a-f]{24}$/;
const KNOWN_EVENTS = new Set<string>(Object.values(SOCKET_EVENTS));

export const userRoom = (userId: string) => `user:${userId}`;
export const tenantRoom = (tenantId: string) => `tenant:${tenantId}`;

function readCookieHeader(header: string | undefined, name: string): string | undefined {
  for (const part of header?.split(';') ?? []) {
    const index = part.indexOf('=');
    if (index === -1 || part.slice(0, index).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(index + 1).trim()) || undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/** Mesmas regras do host check e do CORS das rotas HTTP (§11.6). */
function isHandshakeAllowed(req: IncomingMessage): boolean {
  const hostname = req.headers.host?.replace(/:\d+$/, '');
  if (!hostname || !isHostAllowed(hostname, config.ALLOWED_HOSTS)) return false;
  const origin = req.headers.origin;
  return origin === undefined || isOriginAllowed(origin, config.CORS_ORIGINS);
}

type SessionCheck = { ok: true } | { ok: false; reason: SessionRevokedPayload['reason'] };

/** Estado atual da sessão do socket (cache de 60 s do `authenticate`, fallback no Mongo). */
function checkSession({ userId, tenantId, tokenVersion }: SocketData): Promise<SessionCheck> {
  return runWithContext(
    { requestId: 'socket', userId, ...(tenantId && { tenantId }) },
    async (): Promise<SessionCheck> => {
      const user = await loadUserSession(userId, tenantId);
      if (
        !user ||
        user.status !== 'active' ||
        user.tokenVersion !== tokenVersion ||
        user.tenantId !== tenantId
      ) {
        return { ok: false, reason: 'session_revoked' };
      }
      if (tenantId) {
        const tenant = await loadTenantSession(tenantId);
        if (!tenant) return { ok: false, reason: 'session_revoked' };
        if (tenant.status !== 'active') return { ok: false, reason: 'tenant_suspended' };
      }
      return { ok: true };
    },
  );
}

async function authenticateSocket(socket: AppSocket, next: (err?: Error) => void) {
  try {
    const token = readCookieHeader(socket.request.headers.cookie, cookieNames.access);
    const claims = token ? verifyAccessToken(token) : null;
    if (!claims) {
      next(new Error('UNAUTHENTICATED'));
      return;
    }
    const data: SocketData = {
      userId: claims.sub,
      tenantId: claims.tid ?? null,
      tokenVersion: claims.ver,
    };
    const session = await checkSession(data);
    if (!session.ok) {
      next(
        new Error(session.reason === 'tenant_suspended' ? 'TENANT_SUSPENDED' : 'UNAUTHENTICATED'),
      );
      return;
    }
    socket.data = data;
    next();
  } catch (err) {
    logger.warn({ err }, 'falha no handshake do socket');
    next(new Error('SERVICE_UNAVAILABLE'));
  }
}

function parseMessage(raw: string): AppEventMessage | null {
  try {
    const message = JSON.parse(raw) as Partial<AppEventMessage>;
    const target = message.target;
    if (!target || typeof message.event !== 'string' || !KNOWN_EVENTS.has(message.event)) {
      return null;
    }
    const validId = (id: unknown) =>
      id === undefined || (typeof id === 'string' && OBJECT_ID.test(id));
    if (!validId(target.userId) || !validId(target.tenantId)) return null;
    if (!target.userId && !target.tenantId) return null;
    return message as AppEventMessage;
  } catch {
    return null;
  }
}

export interface SocketServer {
  io: AppServer;
  close: () => Promise<void>;
}

export async function createSocketServer(httpServer: HttpServer): Promise<SocketServer> {
  const pubClient = createRedisCacheConnection('socket-pub');
  const subClient = createRedisCacheConnection('socket-sub');
  const bridge: Redis = createRedisCacheConnection('events-sub');

  const io: AppServer = new Server(httpServer, {
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    cors: { origin: isCorsOrigin, credentials: true },
    allowRequest: (req, callback) => callback(null, isHandshakeAllowed(req)),
    adapter: createAdapter(pubClient, subClient),
  });

  io.use((socket, next) => void authenticateSocket(socket, next));

  io.on('connection', (socket) => {
    const { userId, tenantId } = socket.data;
    void socket.join(tenantId ? [userRoom(userId), tenantRoom(tenantId)] : [userRoom(userId)]);
  });

  bridge.on('message', (channel: string, raw: string) => {
    if (channel !== APP_EVENTS_CHANNEL) return;
    const message = parseMessage(raw);
    if (!message) {
      logger.warn('evento em tempo real inválido descartado');
      return;
    }
    const rooms = [
      ...(message.target.userId ? [userRoom(message.target.userId)] : []),
      ...(message.target.tenantId ? [tenantRoom(message.target.tenantId)] : []),
    ];
    // `local`: cada réplica recebe a mensagem do canal e entrega só aos próprios sockets.
    (io.local.to(rooms).emit as (event: string, data: unknown) => boolean)(
      message.event,
      message.data,
    );
    // Revogação publicada pela api (ex.: suspensão da empresa, §14.13): além de avisar o cliente,
    // cada réplica derruba na hora os próprios sockets das salas, sem esperar a revalidação.
    if (message.event === SOCKET_EVENTS.sessionRevoked) io.local.in(rooms).disconnectSockets(true);
  });
  await bridge.subscribe(APP_EVENTS_CHANNEL);

  // §16.2 — sessões revogadas (logout-all, troca de senha, desativação, suspensão) caem em até 15 min.
  const revalidation = setInterval(() => {
    void (async () => {
      const sockets = await io.local.fetchSockets();
      for (const socket of sockets) {
        try {
          const session = await checkSession(socket.data);
          if (session.ok) continue;
          socket.emit('session:revoked', { reason: session.reason });
          socket.disconnect(true);
        } catch (err) {
          logger.warn({ err }, 'falha ao revalidar sessão do socket');
        }
      }
    })();
  }, REVALIDATE_INTERVAL_MS);
  revalidation.unref();

  logger.info('socket.io pronto');

  return {
    io,
    close: async () => {
      clearInterval(revalidation);
      io.local.disconnectSockets(true);
      await bridge.unsubscribe(APP_EVENTS_CHANNEL).catch(() => undefined);
    },
  };
}

function isCorsOrigin(
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void,
): void {
  callback(null, origin === undefined || isOriginAllowed(origin, config.CORS_ORIGINS));
}
