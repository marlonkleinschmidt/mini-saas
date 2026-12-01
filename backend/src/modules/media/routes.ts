// §14.9 — /api/media. O conteúdo só sai por `/:id/content`, com URL assinada + sessão do mesmo
// usuário (§18.3); nenhum arquivo é servido estaticamente.
import {
  idParamsSchema,
  mediaContentQuerySchema,
  mediaSignedUrlQuerySchema,
  mediaUploadSchema,
} from '@mini-saas/shared';
import { Router } from 'express';

import { config } from '../../core/config.js';
import { authenticate } from '../../core/middlewares/authenticate.js';
import { authorize } from '../../core/middlewares/authorize.js';
import { rateLimits } from '../../core/middlewares/rate-limit.js';
import { validate } from '../../core/middlewares/validate.js';

import { mediaController as controller } from './controller.js';
import { uploadSingleFile } from './upload.js';

const MB = 1024 * 1024;

export const mediaRouter = Router();

mediaRouter.use(authenticate, rateLimits.authenticated);

// Autenticação, permissão e rate limit antes do Multer: nada chega ao disco sem passar por eles.
mediaRouter.post(
  '/',
  authorize('media:upload'),
  rateLimits.uploads,
  uploadSingleFile('file', config.MEDIA_MAX_UPLOAD_MB * MB),
  validate({ body: mediaUploadSchema }),
  controller.upload,
);
mediaRouter.get(
  '/:id',
  authorize('media:read'),
  validate({ params: idParamsSchema }),
  controller.getById,
);
mediaRouter.get(
  '/:id/signed-url',
  authorize('media:read'),
  validate({ params: idParamsSchema, query: mediaSignedUrlQuerySchema }),
  controller.signedUrl,
);
mediaRouter.get(
  '/:id/content',
  authorize('media:read'),
  validate({ params: idParamsSchema, query: mediaContentQuerySchema }),
  controller.content,
);
// "Dono ou owner/admin" (§14.9) é regra de instância no service.
mediaRouter.delete(
  '/:id',
  authorize('media:read'),
  validate({ params: idParamsSchema }),
  controller.remove,
);
