// §14.8 — /api/products (catálogo do tenant da sessão). `/categories` antes de `/:id`.
import {
  idParamsSchema,
  productInputSchema,
  productListQuerySchema,
  productUpdateSchema,
} from '@mini-saas/shared';
import { Router } from 'express';

import { authenticate } from '../../core/middlewares/authenticate.js';
import { authorize } from '../../core/middlewares/authorize.js';
import { rateLimits } from '../../core/middlewares/rate-limit.js';
import { validate } from '../../core/middlewares/validate.js';

import { productsController as controller } from './controller.js';

export const productsRouter = Router();

productsRouter.use(authenticate, rateLimits.authenticated);

productsRouter.get(
  '/',
  authorize('products:read'),
  validate({ query: productListQuerySchema }),
  controller.list,
);
productsRouter.get('/categories', authorize('products:read'), controller.categories);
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
