// §10.2 — estado que o `authenticate` revalida a cada requisição (status e tokenVersion do usuário,
// status do tenant), com cache de 60 s no redis_cache e fallback no Mongo. Chaves prefixadas por
// usuário/tenant (§10.5). Quem altera esse estado chama as funções de invalidação.

import { logger } from '../../core/logger.js';
import { getRedisCache } from '../../core/redis.js';
import { TenantModel } from '../tenants/model.js';
import { UserModel } from '../users/model.js';

import type { PlatformRole, TenantRole, TenantStatus, UserStatus } from '@mini-saas/shared';

const CACHE_TTL_SECONDS = 60;

export interface UserSessionState {
  tenantId: string | null;
  role: TenantRole | null;
  platformRole: PlatformRole | null;
  status: UserStatus;
  tokenVersion: number;
}

export interface TenantSessionState {
  status: TenantStatus;
}

const userKey = (userId: string) => `u:${userId}:session`;
const tenantKey = (tenantId: string) => `t:${tenantId}:status`;

// Falha do redis_cache não derruba a autenticação: o Mongo continua sendo a fonte de verdade.
async function cached<T>(key: string, load: () => Promise<T | null>): Promise<T | null> {
  try {
    const hit = await getRedisCache().get(key);
    if (hit) return JSON.parse(hit) as T;
  } catch (err) {
    logger.warn({ err, key }, 'cache de sessão indisponível; lendo do mongo');
  }
  const value = await load();
  if (value) {
    try {
      await getRedisCache().set(key, JSON.stringify(value), 'EX', CACHE_TTL_SECONDS);
    } catch (err) {
      logger.warn({ err, key }, 'falha ao gravar o cache de sessão');
    }
  }
  return value;
}

/**
 * Estado do usuário do JWT. Com `tenantId`, o contexto ALS já tem o tenant e a leitura passa pelo
 * plugin de tenant; sem ele (superadmin, que não tem tenant), a leitura pelo id do JWT verificado
 * é feita em modo plataforma.
 */
export function loadUserSession(
  userId: string,
  tenantId: string | null,
): Promise<UserSessionState | null> {
  return cached(userKey(userId), async () => {
    const user = await UserModel.findOne({ _id: userId })
      .select('+tokenVersion tenantId role platformRole status')
      .setOptions({ platform: tenantId === null })
      .lean();
    if (!user) return null;
    return {
      tenantId: user.tenantId?.toString() ?? null,
      role: user.role,
      platformRole: user.platformRole,
      status: user.status,
      tokenVersion: user.tokenVersion,
    };
  });
}

export function loadTenantSession(tenantId: string): Promise<TenantSessionState | null> {
  return cached(tenantKey(tenantId), async () => {
    const tenant = await TenantModel.findById(tenantId).select('status').lean();
    return tenant ? { status: tenant.status } : null;
  });
}

async function invalidate(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  try {
    await getRedisCache().del(...keys);
  } catch (err) {
    // Sem a invalidação, o estado antigo vale no máximo até o TTL de 60 s.
    logger.warn({ err, keys: keys.length }, 'falha ao invalidar o cache de sessão');
  }
}

/** Chamar após mudar status, papel ou tokenVersion do(s) usuário(s). */
export async function invalidateUserSession(...userIds: string[]): Promise<void> {
  await invalidate(userIds.map(userKey));
}

/** Chamar após mudar o status do tenant (suspensão/reativação). */
export async function invalidateTenantSession(tenantId: string): Promise<void> {
  await invalidate([tenantKey(tenantId)]);
}
