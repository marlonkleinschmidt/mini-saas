// §14.6 — controller da equipe: lê `req.validated` e delega ao service (nunca importa models).
import { BaseController } from '../../base/http/base-controller.js';
import { getAuth } from '../../core/middlewares/authenticate.js';

import { usersService, type UsersService } from './service.js';

import type {
  IdParams,
  UpdateUserRoleInput,
  UpdateUserStatusInput,
  UserListQuery,
} from '@mini-saas/shared';
import type { RequestHandler } from 'express';

class UsersController extends BaseController<UsersService> {
  list: RequestHandler = async (req, res) => {
    this.paginated(res, await this.service.list(req.validated.query as UserListQuery));
  };

  getById: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    this.ok(res, await this.service.getById(id));
  };

  updateRole: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    const { role } = req.validated.body as UpdateUserRoleInput;
    this.ok(res, await this.service.updateRole(getAuth(req), id, role));
  };

  updateStatus: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    const { status } = req.validated.body as UpdateUserStatusInput;
    this.ok(res, await this.service.updateStatus(getAuth(req), id, status));
  };
}

export const usersController = new UsersController(usersService);
