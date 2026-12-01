// §11.1 — access token JWT HS256 `{ sub, tid, role, prole?, ver, sid }`. `sid` (familyId do refresh)
// identifica a sessão em toda requisição: é a ela que o token CSRF fica vinculado (§11.5).
import { PLATFORM_ROLES, TENANT_ROLES } from '@mini-saas/shared';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { z } from 'zod';

import { config, requireConfig } from '../../core/config.js';

const objectIdHex = z.string().regex(/^[0-9a-f]{24}$/);

const claimsSchema = z.object({
  sub: objectIdHex,
  tid: objectIdHex.optional(),
  role: z.enum(TENANT_ROLES).optional(),
  prole: z.enum(PLATFORM_ROLES).optional(),
  ver: z.number().int().min(0),
  sid: z.uuid(),
});

export type AccessTokenClaims = z.infer<typeof claimsSchema>;

export function signAccessToken(claims: AccessTokenClaims): string {
  return jwt.sign(claims, requireConfig('JWT_ACCESS_SECRET'), {
    algorithm: 'HS256',
    expiresIn: config.JWT_ACCESS_TTL as SignOptions['expiresIn'],
  });
}

/**
 * Verifica assinatura, algoritmo e (por padrão) expiração. `ignoreExpiration` serve apenas para
 * descobrir a sessão do CSRF de um token expirado — nunca para autenticar.
 */
export function verifyAccessToken(
  token: string,
  { ignoreExpiration = false } = {},
): AccessTokenClaims | null {
  try {
    const payload = jwt.verify(token, requireConfig('JWT_ACCESS_SECRET'), {
      algorithms: ['HS256'],
      ignoreExpiration,
    });
    const claims = claimsSchema.safeParse(payload);
    return claims.success ? claims.data : null;
  } catch {
    return null;
  }
}
