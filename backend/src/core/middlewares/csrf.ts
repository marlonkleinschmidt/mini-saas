// §11.5 — CSRF double-submit assinado. Cookie (legível pelo JS) = `<nonce>.<HMAC(nonce:sessão)>`,
// onde sessão = familyId do refresh (claim `sid` do access token) ou `anon` antes do login. Toda
// mutação exige o header X-CSRF-Token igual ao cookie e assinado para a sessão atual.
import { hmacSign, hmacVerify, randomToken, safeEqual } from '../../base/crypto/index.js';
import { ForbiddenError } from '../../base/errors/index.js';
import { readCookie } from '../../modules/auth/cookies.js';
import { findActiveRefreshFamily } from '../../modules/auth/sessions.js';
import { verifyAccessToken } from '../../modules/auth/tokens.js';
import { cookieNames, requireConfig } from '../config.js';

import type { Request, RequestHandler } from 'express';

export const ANONYMOUS_CSRF_SESSION = 'anon';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
// Bull Board: SameSite=Lax + authorize superadmin + checagem de Origin (§11.5). Health é montado
// antes deste middleware.
const EXEMPT_PREFIXES = ['/admin/queues'];
// O access token pode já ter expirado no refresh: a sessão só é conhecida após ler o refresh token
// no banco, e a assinatura é conferida pelo próprio fluxo (`assertCsrf` com a familyId).
const DEFERRED_SIGNATURE_PATHS = new Set(['/api/auth/refresh']);

const csrfError = () =>
  new ForbiddenError('Não foi possível validar sua sessão. Recarregue a página.', 'CSRF_INVALID');

export function createCsrfToken(sessionId: string): string {
  const nonce = randomToken(18);
  return `${nonce}.${hmacSign(requireConfig('CSRF_SECRET'), `${nonce}:${sessionId}`)}`;
}

function isCsrfTokenValid(token: string, sessionId: string): boolean {
  const [nonce, signature, ...rest] = token.split('.');
  if (!nonce || !signature || rest.length > 0) return false;
  return hmacVerify(requireConfig('CSRF_SECRET'), `${nonce}:${sessionId}`, signature);
}

/** Token do double-submit: header e cookie presentes e iguais. */
function readSubmittedToken(req: Request): string | null {
  const header = req.get('x-csrf-token');
  const cookie = readCookie(req, cookieNames.csrf);
  return header && cookie && safeEqual(header, cookie) ? cookie : null;
}

/**
 * Sessão do access token (assinatura conferida, expiração ignorada: só identifica a sessão, quem
 * autentica é o `authenticate`).
 */
export function csrfSessionFromAccessToken(req: Request): string | null {
  const token = readCookie(req, cookieNames.access);
  return token ? (verifyAccessToken(token, { ignoreExpiration: true })?.sid ?? null) : null;
}

export function assertCsrf(req: Request, sessionId: string): void {
  const token = readSubmittedToken(req);
  if (!token || !isCsrfTokenValid(token, sessionId)) throw csrfError();
}

export const csrf: RequestHandler = async (req, _res, next) => {
  if (
    !MUTATING_METHODS.has(req.method) ||
    EXEMPT_PREFIXES.some((prefix) => req.path.startsWith(prefix))
  ) {
    next();
    return;
  }
  if (DEFERRED_SIGNATURE_PATHS.has(req.path)) {
    if (!readSubmittedToken(req)) throw csrfError();
    next();
    return;
  }
  const accessSessionId = csrfSessionFromAccessToken(req);
  if (accessSessionId) {
    assertCsrf(req, accessSessionId);
    next();
    return;
  }
  // Sem access token (ex.: expirou), o `GET /api/auth/csrf` assina para a família de um refresh
  // ainda válido (D-20). Rotas públicas de /api/auth (login, cadastro...) aceitam esse token ou o
  // anônimo; o cookie de refresh só viaja para /api/auth.
  const token = readSubmittedToken(req);
  if (!token) throw csrfError();
  if (isCsrfTokenValid(token, ANONYMOUS_CSRF_SESSION)) {
    next();
    return;
  }
  const rawRefreshToken = readCookie(req, cookieNames.refresh);
  const familyId = rawRefreshToken ? await findActiveRefreshFamily(rawRefreshToken) : null;
  if (!familyId || !isCsrfTokenValid(token, familyId)) throw csrfError();
  next();
};
