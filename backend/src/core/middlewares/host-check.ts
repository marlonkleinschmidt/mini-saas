// §11.6 (4) — rejeita hosts fora de ALLOWED_HOSTS. Entrada iniciada por "." casa o domínio e
// qualquer subdomínio (".mini-saas.com.br" → "mini-saas.com.br" e "x.mini-saas.com.br").

import { AppError } from '../../base/errors/index.js';
import { config } from '../config.js';

import type { RequestHandler } from 'express';

export function isHostAllowed(hostname: string, allowed: readonly string[]): boolean {
  const host = hostname.toLowerCase();
  return allowed.some((entry) =>
    entry.startsWith('.') ? host === entry.slice(1) || host.endsWith(entry) : host === entry,
  );
}

export const hostCheck: RequestHandler = (req, _res, next) => {
  // `req.hostname` já descarta a porta e respeita `trust proxy` (X-Forwarded-Host).
  const hostname = req.hostname as string | undefined;
  if (!hostname || !isHostAllowed(hostname, config.ALLOWED_HOSTS)) {
    next(new AppError(400, 'INVALID_HOST', 'Host não permitido.'));
    return;
  }
  next();
};
