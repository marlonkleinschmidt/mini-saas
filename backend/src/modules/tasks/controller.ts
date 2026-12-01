// §14.12 — controller de tarefas (sempre do usuário da sessão).
import { BaseController } from '../../base/http/base-controller.js';
import { getAuth } from '../../core/middlewares/authenticate.js';

import { tasksService, type TasksService } from './service.js';

import type { IdParams, TaskListQuery } from '@mini-saas/shared';
import type { RequestHandler } from 'express';

class TasksController extends BaseController<TasksService> {
  list: RequestHandler = async (req, res) => {
    const query = req.validated.query as TaskListQuery;
    this.paginated(res, await this.service.list(getAuth(req), query));
  };

  get: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    this.ok(res, await this.service.get(getAuth(req), id));
  };
}

export const tasksController = new TasksController(tasksService);
