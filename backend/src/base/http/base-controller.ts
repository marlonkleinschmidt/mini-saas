// §23.2 / §14.1 — helpers de resposta no formato padrão. Controllers recebem dados já validados
// (`req.validated`), chamam o service e nunca importam models.
import type { Paginated } from '@mini-saas/shared';
import type { Response } from 'express';

export abstract class BaseController<TService> {
  constructor(protected readonly service: TService) {}

  protected ok = <T>(res: Response, data: T) => res.status(200).json({ data });
  protected created = <T>(res: Response, data: T) => res.status(201).json({ data });
  protected accepted = <T>(res: Response, data: T) => res.status(202).json({ data });
  protected noContent = (res: Response) => res.status(204).end();
  protected paginated = <T>(res: Response, result: Paginated<T>) => res.status(200).json(result);
}
