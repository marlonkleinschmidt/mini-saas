// §14.8 — controller de produtos: lê `req.validated` e delega ao service (nunca importa models).
import { BaseController } from '../../base/http/base-controller.js';
import { getAuth } from '../../core/middlewares/authenticate.js';

import { productsService, type ProductsService } from './service.js';

import type {
  IdParams,
  ProductInput,
  ProductListQuery,
  ProductUpdateInput,
} from '@mini-saas/shared';
import type { RequestHandler } from 'express';

class ProductsController extends BaseController<ProductsService> {
  list: RequestHandler = async (req, res) => {
    this.paginated(res, await this.service.list(req.validated.query as ProductListQuery));
  };

  categories: RequestHandler = async (_req, res) => {
    this.ok(res, await this.service.categories());
  };

  getById: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    this.ok(res, await this.service.getById(id));
  };

  create: RequestHandler = async (req, res) => {
    const input = req.validated.body as ProductInput;
    this.created(res, await this.service.create(getAuth(req), input));
  };

  update: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    const input = req.validated.body as ProductUpdateInput;
    this.ok(res, await this.service.update(getAuth(req), id, input));
  };

  remove: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    await this.service.remove(id);
    this.noContent(res);
  };
}

export const productsController = new ProductsController(productsService);
