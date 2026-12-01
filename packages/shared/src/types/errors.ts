import type { ErrorCode } from '../constants/error-codes.js';

// §14.1 — corpo das respostas de erro: { error: { code, message, details?, requestId } }.
export interface ErrorDetail {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    details?: ErrorDetail[];
    requestId: string;
  };
}
