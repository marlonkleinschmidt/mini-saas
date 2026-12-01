import { AppError } from '../../base/errors/index.js';

import type { RequestHandler } from 'express';

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', 'Recurso não encontrado.'));
};
