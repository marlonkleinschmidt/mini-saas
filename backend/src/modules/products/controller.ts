// §14.8 — controller de produtos: lê `req.validated` e delega ao service (nunca importa models).
import { BaseController } from '../../base/http/base-controller.js';
import { getAuth } from '../../core/middlewares/authenticate.js';
import { contentDisposition } from '../media/service.js';

import { IMPORT_TEMPLATE, productImportService } from './import.js';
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

  /** §20.2 — CSV enviado (Multer) → media + tarefa: `202 { data: { task } }`. */
  import: RequestHandler = async (req, res) => {
    this.accepted(res, { task: await productImportService.start(getAuth(req), req.file) });
  };

  importTemplate: RequestHandler = (_req, res) => {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', contentDisposition('attachment', IMPORT_TEMPLATE.fileName));
    res.setHeader('Cache-Control', 'no-store');
    res.send(IMPORT_TEMPLATE.content);
  };

  remove: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    await this.service.remove(id);
    this.noContent(res);
  };
}

export const productsController = new ProductsController(productsService);
