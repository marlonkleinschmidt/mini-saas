import type { ErrorCode } from '@mini-saas/shared';

export interface ErrorDetail {
  field: string;
  message: string;
}

// §14.1 / §23.3 — erro de aplicação já no formato da resposta. Mensagens em pt-BR.
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(details?: ErrorDetail[], message = 'Verifique os campos destacados.') {
    super(400, 'VALIDATION_ERROR', message, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(
    message = 'Sua sessão expirou. Entre novamente.',
    code: ErrorCode = 'UNAUTHENTICATED',
  ) {
    super(401, code, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Você não tem permissão para esta ação.', code: ErrorCode = 'FORBIDDEN') {
    super(403, code, message);
  }
}

/** Recurso inexistente ou de outro tenant — sempre 404, nunca 403 (§11.9). */
export class NotFoundError extends AppError {
  constructor(resource?: string) {
    super(404, 'NOT_FOUND', resource ? `${resource} não encontrado.` : 'Registro não encontrado.');
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Já existe um registro com esses dados.', details?: ErrorDetail[]) {
    super(409, 'CONFLICT', message, details);
  }
}

export class RateLimitError extends AppError {
  constructor(message = 'Muitas tentativas. Tente novamente em instantes.') {
    super(429, 'RATE_LIMITED', message);
  }
}

/**
 * Operação de dados sem contexto de tenant (ou com tenant divergente). É erro de programação:
 * o errorHandler responde 500 genérico e loga a mensagem como `error` (§10.3).
 */
export class TenantContextError extends AppError {
  constructor(reason: string) {
    super(500, 'INTERNAL_ERROR', `Contexto de tenant inválido: ${reason}`);
  }
}
