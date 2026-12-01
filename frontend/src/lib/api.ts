// §21.4 — cliente HTTP. Cookies httpOnly carregam a sessão; mutações levam `X-CSRF-Token` lido do
// cookie CSRF (double-submit, §11.5); 401 dispara um único refresh compartilhado (single-flight) e
// todo erro vira `ApiError`.
import axios, { isAxiosError, type AxiosError, type InternalAxiosRequestConfig } from 'axios';

import type { ApiErrorBody, ErrorCode, ErrorDetail } from '@mini-saas/shared';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Não tenta refresh em 401 (rotas do próprio fluxo de sessão). */
    skipAuthRefresh?: boolean;
    _authRetried?: boolean;
    _csrfRetried?: boolean;
  }
}

export type ApiErrorCode = ErrorCode | 'NETWORK_ERROR';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly details: ErrorDetail[] = [],
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '/api',
  withCredentials: true,
  timeout: 30_000,
});

// Nome do cookie por ambiente (§11.1): `__Host-` exige HTTPS, então só existe em produção.
const CSRF_COOKIE_NAMES = ['__Host-csrf_token', 'csrf_token'];
const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete']);

function readCsrfCookie(): string | null {
  const cookies = new Map(
    document.cookie.split('; ').map((pair) => {
      const index = pair.indexOf('=');
      return [pair.slice(0, index), decodeURIComponent(pair.slice(index + 1))] as const;
    }),
  );
  for (const name of CSRF_COOKIE_NAMES) {
    const value = cookies.get(name);
    if (value) return value;
  }
  return null;
}

let csrfRequest: Promise<void> | null = null;

/** Emite um token CSRF novo (cookie) para a sessão atual; chamadas simultâneas compartilham o GET. */
function fetchCsrfToken(): Promise<void> {
  csrfRequest ??= api
    .get('/auth/csrf', { skipAuthRefresh: true })
    .then(() => undefined)
    .finally(() => {
      csrfRequest = null;
    });
  return csrfRequest;
}

let refreshRequest: Promise<void> | null = null;

function refreshSession(): Promise<void> {
  refreshRequest ??= api
    .post('/auth/refresh', undefined, { skipAuthRefresh: true })
    .then(() => undefined)
    .finally(() => {
      refreshRequest = null;
    });
  return refreshRequest;
}

const sessionExpiredListeners = new Set<() => void>();

/** Avisado quando o refresh falha: a sessão acabou e o usuário precisa entrar de novo. */
export function onSessionExpired(listener: () => void): () => void {
  sessionExpiredListeners.add(listener);
  return () => sessionExpiredListeners.delete(listener);
}

/**
 * Renova a sessão fora de uma requisição HTTP (ex.: handshake do Socket.IO recusado com o access
 * token expirado). Se o refresh falhar, avisa que a sessão acabou e devolve `false`.
 */
export async function renewSession(): Promise<boolean> {
  try {
    await refreshSession();
    return true;
  } catch {
    sessionExpiredListeners.forEach((listener) => listener());
    return false;
  }
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (isAxiosError<ApiErrorBody>(error)) {
    const body = error.response?.data?.error;
    if (error.response && body) {
      return new ApiError(
        error.response.status,
        body.code,
        body.message,
        body.details,
        body.requestId,
      );
    }
    if (error.response) {
      return new ApiError(
        error.response.status,
        error.response.status >= 500 ? 'INTERNAL_ERROR' : 'VALIDATION_ERROR',
        'Ocorreu um erro inesperado. Tente novamente.',
      );
    }
  }
  return new ApiError(
    0,
    'NETWORK_ERROR',
    'Não foi possível conectar ao servidor. Verifique sua conexão.',
  );
}

api.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  if (!MUTATING_METHODS.has((config.method ?? 'get').toLowerCase())) return config;
  let token = readCsrfCookie();
  if (!token) {
    await fetchCsrfToken();
    token = readCsrfCookie();
  }
  if (token) config.headers.set('X-CSRF-Token', token);
  return config;
});

api.interceptors.response.use(undefined, async (error: AxiosError<ApiErrorBody>) => {
  const config = error.config;
  const apiError = toApiError(error);
  if (!config) throw apiError;

  if (apiError.code === 'UNAUTHENTICATED' && !config.skipAuthRefresh && !config._authRetried) {
    config._authRetried = true;
    try {
      await refreshSession();
    } catch {
      sessionExpiredListeners.forEach((listener) => listener());
      throw apiError;
    }
    return api(config);
  }

  // Token CSRF de outra sessão (ex.: login em outra aba): emite um novo e repete uma vez.
  if (apiError.code === 'CSRF_INVALID' && !config._csrfRetried) {
    config._csrfRetried = true;
    await fetchCsrfToken();
    return api(config);
  }

  throw apiError;
});
