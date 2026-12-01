// §10.2 — contexto da requisição/job em AsyncLocalStorage. O tenant vem SOMENTE daqui (JWT ou
// payload de job validado), nunca de body, query, params ou header.
import { AsyncLocalStorage } from 'node:async_hooks';

import type { PlatformRole, TenantRole } from '@mini-saas/shared';

export interface RequestContext {
  requestId: string;
  tenantId?: string;
  userId?: string;
  role?: TenantRole;
  platformRole?: PlatformRole;
  /** Query de plataforma explícita: o plugin de tenant não filtra (§10.3). */
  isPlatform?: boolean;
}

export const contextStorage = new AsyncLocalStorage<RequestContext>();

export const getContext = (): RequestContext | undefined => contextStorage.getStore();

export const runWithContext = <T>(ctx: RequestContext, fn: () => T): T =>
  contextStorage.run(ctx, fn);

/**
 * Executa `fn` como operação de plataforma (sem filtro de tenant). Permitido apenas em
 * login/refresh/reset por email, scripts, jobs de manutenção e /api/platform/* (§10.3) —
 * todo uso precisa de um comentário justificando.
 */
export const runAsPlatform = <T>(fn: () => T): T =>
  contextStorage.run({ ...(getContext() ?? { requestId: 'platform' }), isPlatform: true }, fn);
