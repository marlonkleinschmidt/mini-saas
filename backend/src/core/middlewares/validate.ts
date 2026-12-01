// §14.1 — validate({ body, params, query }) com schemas Zod de @mini-saas/shared. O resultado
// (com coerções e defaults aplicados) fica em `req.validated`; os controllers só leem dali.
import { z } from 'zod';

import { ValidationError, type ErrorDetail } from '../../base/errors/index.js';

import type { RequestHandler } from 'express';

z.config(z.locales.pt());

type Part = 'body' | 'params' | 'query';
type ValidationSchemas = Partial<Record<Part, z.ZodType>>;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      validated: { body?: unknown; params?: unknown; query?: unknown };
    }
  }
}

export function toErrorDetails(error: z.ZodError, prefix?: string): ErrorDetail[] {
  return error.issues.flatMap((issue) => {
    const base = [prefix, ...issue.path.map(String)].filter(Boolean).join('.');
    // `.strict()` reporta as chaves extras em um único issue sem caminho; vira um detalhe por chave.
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({
        field: base ? `${base}.${key}` : key,
        message: 'Campo não permitido.',
      }));
    }
    return [{ field: base, message: issue.message }];
  });
}

export function validate(schemas: ValidationSchemas): RequestHandler {
  const parts = Object.entries(schemas) as [Part, z.ZodType][];
  return async (req, _res, next) => {
    const validated: Express.Request['validated'] = {};
    const details: ErrorDetail[] = [];
    for (const [part, schema] of parts) {
      const result = await schema.safeParseAsync(req[part]);
      if (result.success) {
        validated[part] = result.data;
      } else {
        // Campos do body sem prefixo (casam com os nomes do formulário); params/query prefixados.
        details.push(...toErrorDetails(result.error, part === 'body' ? undefined : part));
      }
    }
    if (details.length > 0) {
      next(new ValidationError(details));
      return;
    }
    req.validated = validated;
    next();
  };
}
