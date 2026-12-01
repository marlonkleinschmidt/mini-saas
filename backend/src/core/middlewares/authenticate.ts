// §10.2 / §11.1 — autentica pelo cookie do access token: JWT válido, usuário ativo, `tokenVersion`
// igual à claim `ver` e tenant ativo (estado com cache de 60 s). Preenche o contexto ALS — a ÚNICA
// origem do tenantId das requisições — e `req.auth`.
import { getContext } from '../../base/context/tenant-context.js';
import { ForbiddenError, UnauthorizedError } from '../../base/errors/index.js';
import { readCookie } from '../../modules/auth/cookies.js';
import { loadTenantSession, loadUserSession } from '../../modules/auth/session-state.js';
import { verifyAccessToken } from '../../modules/auth/tokens.js';
import { cookieNames } from '../config.js';

import type { PlatformRole, TenantRole } from '@mini-saas/shared';
import type { Request, RequestHandler } from 'express';

export interface AuthContext {
  userId: string;
  tenantId: string | null;
  role: TenantRole | null;
  platformRole: PlatformRole | null;
  /** familyId do refresh token da sessão atual. */
  sessionId: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export const authenticate: RequestHandler = async (req, _res, next) => {
  const token = readCookie(req, cookieNames.access);
  const claims = token ? verifyAccessToken(token) : null;
  if (!claims) throw new UnauthorizedError();

  const ctx = getContext();
  if (!ctx) throw new Error('authenticate exige o middleware requestContext');
  const tenantId = claims.tid ?? null;
  // O tenant entra no contexto antes da leitura do usuário: ela já passa pelo plugin de tenant.
  ctx.tenantId = claims.tid;
  ctx.userId = claims.sub;

  const user = await loadUserSession(claims.sub, tenantId);
  if (
    !user ||
    user.status !== 'active' ||
    user.tokenVersion !== claims.ver ||
    user.tenantId !== tenantId
  ) {
    throw new UnauthorizedError();
  }

  if (tenantId) {
    const tenant = await loadTenantSession(tenantId);
    if (!tenant) throw new UnauthorizedError();
    if (tenant.status !== 'active') {
      throw new ForbiddenError('O acesso desta empresa está suspenso.', 'TENANT_SUSPENDED');
    }
  }

  // Papel vem do banco (cache), não do JWT: mudanças valem sem esperar o token expirar.
  ctx.role = user.role ?? undefined;
  ctx.platformRole = user.platformRole ?? undefined;
  req.auth = {
    userId: claims.sub,
    tenantId,
    role: user.role,
    platformRole: user.platformRole,
    sessionId: claims.sid,
  };
  next();
};

/** `req.auth` em rotas montadas após `authenticate`. */
export function getAuth(req: Request): AuthContext {
  if (!req.auth) throw new UnauthorizedError();
  return req.auth;
}
