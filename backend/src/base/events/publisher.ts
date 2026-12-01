// §16.1 — publica eventos em tempo real no canal `app:events` (redis_cache). A api assina o canal e
// entrega aos sockets das salas `user:{id}`/`tenant:{id}` (core/socket.ts). Worker e api publicam por
// aqui; o alvo vem sempre de dados do servidor (contexto/documento), nunca do cliente.
import { APP_EVENTS_CHANNEL, type ServerToClientEvents } from '@mini-saas/shared';

import { logger } from '../../core/logger.js';
import { getRedisCache } from '../../core/redis.js';

export interface EventTarget {
  userId?: string;
  tenantId?: string;
}

export type AppEventName = keyof ServerToClientEvents;
export type AppEventData<E extends AppEventName> = Parameters<ServerToClientEvents[E]>[0];

export interface AppEventMessage<E extends AppEventName = AppEventName> {
  target: EventTarget;
  event: E;
  data: AppEventData<E>;
}

/**
 * Evento em tempo real é efeito colateral: falha ao publicar é registrada e não interrompe o fluxo
 * (o estado persistido continua consultável por REST e é recarregado na reconexão do socket).
 */
export async function publishEvent<E extends AppEventName>(
  target: EventTarget,
  event: E,
  data: AppEventData<E>,
): Promise<void> {
  if (!target.userId && !target.tenantId) throw new Error('evento sem destino');
  const message: AppEventMessage<E> = { target, event, data };
  try {
    await getRedisCache().publish(APP_EVENTS_CHANNEL, JSON.stringify(message));
  } catch (err) {
    logger.warn({ err, event }, 'falha ao publicar evento em tempo real');
  }
}
