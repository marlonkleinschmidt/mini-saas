// §13 — permissão de papel por rota: `authorize('products:create')`, sempre após `authenticate`.
// Regras de instância (ex.: "só o dono da conversa") ficam nos services.
import { ForbiddenError } from '../../base/errors/index.js';
import { hasPermission } from '../permissions.js';

import { getAuth } from './authenticate.js';

import type { Permission } from '@mini-saas/shared';
import type { RequestHandler } from 'express';

export function authorize(permission: Permission): RequestHandler {
  return (req, _res, next) => {
    if (!hasPermission(getAuth(req), permission)) throw new ForbiddenError();
    next();
  };
}
