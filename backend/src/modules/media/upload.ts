// §18.2 — recepção de upload com Multer em disco (MEDIA_ROOT/tmp, nome = uuid). O tipo real é
// conferido depois pelos magic bytes (service). O temporário é sempre apagado ao fim da resposta:
// se o service já o moveu para o destino final, a remoção não encontra nada.
import { randomUUID } from 'node:crypto';

import multer from 'multer';

import { AppError, ValidationError } from '../../base/errors/index.js';
import { logger } from '../../core/logger.js';

import { ensureTmpDir, removeFile } from './storage.js';

import type { RequestHandler } from 'express';

const fileTooLarge = () =>
  new AppError(413, 'FILE_TOO_LARGE', 'O arquivo excede o tamanho máximo permitido.');

function toUploadError(err: unknown, field: string): unknown {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') return fileTooLarge();
    if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
      return new ValidationError([{ field, message: 'Envie um único arquivo neste campo.' }]);
    }
    return new ValidationError(undefined, 'Requisição inválida.');
  }
  // Erros de parsing do multipart (busboy) não têm `code`; erros de disco têm e seguem como 500.
  if (err instanceof Error && !('code' in err)) {
    return new ValidationError(undefined, 'Requisição inválida.');
  }
  return err;
}

/** Aceita um único arquivo em `field`, até `maxBytes`, e no máximo 5 campos de texto. */
export function uploadSingleFile(field: string, maxBytes: number): RequestHandler {
  const handler = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => {
        ensureTmpDir().then(
          (dir) => cb(null, dir),
          (err: Error) => cb(err, ''),
        );
      },
      filename: (_req, _file, cb) => cb(null, randomUUID()),
    }),
    limits: { fileSize: maxBytes, files: 1, fields: 5, fieldSize: 1024, parts: 6 },
    // Navegadores enviam o nome do arquivo em UTF-8 sem declarar o charset.
    defParamCharset: 'utf8',
  }).single(field);

  return (req, res, next) => {
    res.on('close', () => {
      const tmpPath = req.file?.path;
      if (!tmpPath) return;
      removeFile(tmpPath).catch((err: unknown) =>
        logger.warn({ err }, 'falha ao remover upload temporário'),
      );
    });
    handler(req, res, (err?: unknown) => next(err ? toUploadError(err, field) : undefined));
  };
}
