// §11.1 — cookies de sessão. Nomes por ambiente em `cookieNames` (core/config); `Secure` só em
// produção (os prefixos __Host-/__Secure- exigem HTTPS).
import {
  accessTokenTtlMs,
  cookieNames,
  isProduction,
  refreshTokenTtlMs,
} from '../../core/config.js';

import type { CookieOptions, Request, Response } from 'express';

const REFRESH_PATH = '/api/auth';

const accessOptions: CookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'lax',
  path: '/',
};
const refreshOptions: CookieOptions = { ...accessOptions, path: REFRESH_PATH };
// Legível pelo JS: o frontend copia o valor para o header X-CSRF-Token (double-submit).
const csrfOptions: CookieOptions = { ...accessOptions, httpOnly: false };

export interface SessionCookies {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
}

export function readCookie(req: Request, name: string): string | undefined {
  const value: unknown = (req.cookies as Record<string, unknown> | undefined)?.[name];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function setAccessCookie(res: Response, accessToken: string): void {
  res.cookie(cookieNames.access, accessToken, { ...accessOptions, maxAge: accessTokenTtlMs });
}

export function setCsrfCookie(res: Response, csrfToken: string): void {
  res.cookie(cookieNames.csrf, csrfToken, { ...csrfOptions, maxAge: refreshTokenTtlMs });
}

export function setSessionCookies(res: Response, cookies: SessionCookies): void {
  setAccessCookie(res, cookies.accessToken);
  res.cookie(cookieNames.refresh, cookies.refreshToken, {
    ...refreshOptions,
    maxAge: refreshTokenTtlMs,
  });
  setCsrfCookie(res, cookies.csrfToken);
}

/** Remove access e refresh; o chamador emite um CSRF anônimo para o próximo login. */
export function clearSessionCookies(res: Response): void {
  res.clearCookie(cookieNames.access, accessOptions);
  res.clearCookie(cookieNames.refresh, refreshOptions);
}
