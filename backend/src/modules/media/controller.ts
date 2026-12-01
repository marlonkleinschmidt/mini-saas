// §14.9 / §18.3 — controller de media: lê `req.validated` e delega ao service (nunca importa models).
// O stream usa `res.sendFile` com `root` = MEDIA_ROOT (Range, Content-Length e bloqueio de
// travessia de caminho pelo próprio Express).
import { NotFoundError } from '../../base/errors/index.js';
import { BaseController } from '../../base/http/base-controller.js';
import { getAuth } from '../../core/middlewares/authenticate.js';

import { contentDisposition, mediaService, type MediaService } from './service.js';
import { mediaRoot } from './storage.js';

import type {
  IdParams,
  MediaContentQuery,
  MediaSignedUrlQuery,
  MediaUploadInput,
} from '@mini-saas/shared';
import type { RequestHandler, Response } from 'express';

function sendStoredFile(res: Response, storageKey: string): Promise<void> {
  return new Promise((resolve, reject) => {
    res.sendFile(
      storageKey,
      { root: mediaRoot, dotfiles: 'deny', cacheControl: false, acceptRanges: true },
      (err?: Error & { code?: string; status?: number }) => {
        if (!err) return resolve();
        // Registro sem arquivo em disco (ex.: removido manualmente) → 404 no formato padrão.
        if (err.code === 'ENOENT' || err.status === 404)
          return reject(new NotFoundError('Arquivo'));
        reject(err);
      },
    );
  });
}

class MediaController extends BaseController<MediaService> {
  upload: RequestHandler = async (req, res) => {
    const input = req.validated.body as MediaUploadInput;
    this.created(res, await this.service.upload(getAuth(req), req.file, input));
  };

  getById: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    this.ok(res, await this.service.getById(getAuth(req), id));
  };

  signedUrl: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    const { disposition } = req.validated.query as MediaSignedUrlQuery;
    this.ok(res, await this.service.createSignedUrl(getAuth(req), id, disposition));
  };

  content: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    const query = req.validated.query as MediaContentQuery;
    const content = await this.service.resolveContent(getAuth(req), id, query);
    res.setHeader('Content-Type', content.mimeType);
    res.setHeader(
      'Content-Disposition',
      contentDisposition(content.disposition, content.originalName),
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', `private, max-age=${content.maxAgeSeconds}`);
    await sendStoredFile(res, content.storageKey);
  };

  remove: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    await this.service.remove(getAuth(req), id);
    this.noContent(res);
  };
}

export const mediaController = new MediaController(mediaService);
