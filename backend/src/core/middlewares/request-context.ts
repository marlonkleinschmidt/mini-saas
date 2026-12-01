// §10.2 — cria o contexto ALS da requisição com o requestId (X-Request-Id validado como UUID ou gerado).
import { randomUUID } from 'node:crypto';

import { contextStorage, type RequestContext } from '../../base/context/tenant-context.js';

import type { RequestHandler } from 'express';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const requestContext: RequestHandler = (req, res, next) => {
  const incoming = req.get('x-request-id');
  const requestId = incoming && UUID_PATTERN.test(incoming) ? incoming : randomUUID();
  // O store é mutável: o `authenticate` preenche tenantId/userId/role depois (§10.2).
  const ctx: RequestContext = { requestId };
  res.setHeader('X-Request-Id', requestId);
  contextStorage.run(ctx, next);
};
