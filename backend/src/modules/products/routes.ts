// §14.8 — /api/products (catálogo do tenant da sessão). `/categories` e `/import` antes de `/:id`.
import {
  idParamsSchema,
  productImportBodySchema,
  productInputSchema,
  productListQuerySchema,
  productUpdateSchema,
} from '@mini-saas/shared';
import { Router } from 'express';

import { config } from '../../core/config.js';
import { authenticate } from '../../core/middlewares/authenticate.js';
import { authorize } from '../../core/middlewares/authorize.js';
import { rateLimits } from '../../core/middlewares/rate-limit.js';
import { validate } from '../../core/middlewares/validate.js';
import { uploadSingleFile } from '../media/upload.js';

import { productsController as controller } from './controller.js';

const MB = 1024 * 1024;

export const productsRouter = Router();

productsRouter.use(authenticate, rateLimits.authenticated);

productsRouter.get(
  '/',
  authorize('products:read'),
  validate({ query: productListQuerySchema }),
  controller.list,
);
productsRouter.get('/categories', authorize('products:read'), controller.categories);
productsRouter.get('/import/template', authorize('products:import'), controller.importTemplate);
// §20.2 — autenticação, permissão e rate limit antes do Multer (nada chega ao disco sem eles).
productsRouter.post(
  '/import',
  authorize('products:import'),
  rateLimits.uploads,
  uploadSingleFile('file', config.IMPORT_MAX_UPLOAD_MB * MB),
  validate({ body: productImportBodySchema }),
  controller.import,
);
productsRouter.get(
  '/:id',
  authorize('products:read'),
  validate({ params: idParamsSchema }),
  controller.getById,
);
productsRouter.post(
  '/',
  authorize('products:create'),
  validate({ body: productInputSchema }),
  controller.create,
);
productsRouter.patch(
  '/:id',
  authorize('products:update'),
  validate({ params: idParamsSchema, body: productUpdateSchema }),
  controller.update,
);
productsRouter.delete(
  '/:id',
  authorize('products:delete'),
  validate({ params: idParamsSchema }),
  controller.remove,
);
