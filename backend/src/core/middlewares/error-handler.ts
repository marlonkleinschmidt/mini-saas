// §14.1 / §23.3 — converte qualquer erro no formato padrão
// { error: { code, message (pt-BR), details?, requestId } }. Erros 5xx nunca expõem detalhes.
import mongoose from 'mongoose';
import { ZodError } from 'zod';

import { getContext } from '../../base/context/tenant-context.js';
import { AppError, ConflictError, ValidationError } from '../../base/errors/index.js';
import { logger } from '../logger.js';

import { toErrorDetails } from './validate.js';

import type { ErrorRequestHandler } from 'express';

const INTERNAL_MESSAGE = 'Ocorreu um erro inesperado. Tente novamente.';

interface DuplicateKeyError {
  code: 11000;
  keyValue?: Record<string, unknown>;
  keyPattern?: Record<string, unknown>;
}

const isDuplicateKeyError = (err: unknown): err is DuplicateKeyError =>
  typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000;

/** Erros do body-parser (`express.json`) carregam `type` e `status`. */
const isBodyParserError = (err: unknown): err is { type: string; status: number } =>
  typeof err === 'object' &&
  err !== null &&
  typeof (err as { type?: unknown }).type === 'string' &&
  typeof (err as { status?: unknown }).status === 'number';

function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError) return new ValidationError(toErrorDetails(err));

  if (err instanceof mongoose.Error.ValidationError) {
    return new ValidationError(
      Object.entries(err.errors).map(([field, error]) => ({ field, message: error.message })),
    );
  }
  if (err instanceof mongoose.Error.CastError) {
    return new ValidationError([{ field: err.path, message: 'Valor inválido.' }]);
  }
  if (err instanceof mongoose.Error.StrictModeError) {
    return new ValidationError([{ field: err.path, message: 'Campo não permitido.' }]);
  }
  if (isDuplicateKeyError(err)) {
    const fields = Object.keys(err.keyValue ?? err.keyPattern ?? {}).filter(
      (field) => field !== 'tenantId',
    );
    return new ConflictError(
      undefined,
      fields.map((field) => ({ field, message: 'Já está em uso.' })),
    );
  }

  if (isBodyParserError(err)) {
    if (err.type === 'entity.too.large') {
      return new AppError(
        413,
        'PAYLOAD_TOO_LARGE',
        'O conteúdo enviado excede o tamanho máximo permitido.',
      );
    }
    if (err.status < 500) return new ValidationError(undefined, 'Requisição inválida.');
  }

  return new AppError(500, 'INTERNAL_ERROR', INTERNAL_MESSAGE);
}

export const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  const appError = toAppError(err);
  const isServerError = appError.status >= 500;
  if (isServerError) {
    logger.error({ err }, 'erro não tratado na requisição');
  } else {
    logger.debug({ code: appError.code, status: appError.status }, 'requisição rejeitada');
  }

  const requestId = getContext()?.requestId ?? String(res.getHeader('X-Request-Id') ?? '');
  res.status(appError.status).json({
    error: {
      code: appError.code,
      message: isServerError ? INTERNAL_MESSAGE : appError.message,
      ...(!isServerError && appError.details?.length && { details: appError.details }),
      requestId,
    },
  });
};
