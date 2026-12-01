// §11.6 (6) — CORS restrito a CORS_ORIGINS, com credenciais. `https://*.dominio` aceita exatamente
// um nível de subdomínio (ex.: https://app.dominio, mas não https://a.b.dominio nem https://dominio).
import cors from 'cors';

import { config } from '../config.js';

export function isOriginAllowed(origin: string, allowed: readonly string[]): boolean {
  const normalized = origin.toLowerCase();
  return allowed.some((entry) => {
    const wildcard = entry.indexOf('://*.');
    if (wildcard === -1) return normalized === entry;
    const scheme = entry.slice(0, wildcard + 3); // "https://"
    const suffix = entry.slice(wildcard + 4); // ".dominio[:porta]"
    if (!normalized.startsWith(scheme) || !normalized.endsWith(suffix)) return false;
    const label = normalized.slice(scheme.length, normalized.length - suffix.length);
    return /^[a-z0-9-]+$/.test(label);
  });
}

export const corsMiddleware = cors({
  credentials: true,
  // Sem header Origin (mesma origem, curl, healthchecks) não há o que validar.
  origin: (origin, callback) => {
    callback(null, origin === undefined || isOriginAllowed(origin, config.CORS_ORIGINS));
  },
});
