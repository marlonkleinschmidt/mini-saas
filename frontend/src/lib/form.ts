// §21.4 — erros do backend nos formulários (React Hook Form). Cada `details[].field` que casa com um
// campo do formulário vira erro do campo; o resto vai para `root.server` (alerta acima do botão).
import { ApiError } from './api';

import type { FieldValues, Path, UseFormGetValues, UseFormSetError } from 'react-hook-form';

const FALLBACK_MESSAGE = 'Ocorreu um erro inesperado. Tente novamente.';

interface FormErrorTarget<T extends FieldValues> {
  setError: UseFormSetError<T>;
  getValues: UseFormGetValues<T>;
}

export function applyApiErrors<T extends FieldValues>(
  form: FormErrorTarget<T>,
  error: unknown,
  /** Valores sem campo na tela (ex.: `token` do link): o erro deles vai para o alerta geral. */
  { hiddenFields = [] }: { hiddenFields?: string[] } = {},
): void {
  const apiError = error instanceof ApiError ? error : null;
  const fields = new Set(Object.keys(form.getValues()));
  hiddenFields.forEach((field) => fields.delete(field));
  const fieldDetails = (apiError?.details ?? []).filter((detail) => fields.has(detail.field));

  fieldDetails.forEach((detail, index) => {
    form.setError(
      detail.field as Path<T>,
      { type: 'server', message: detail.message },
      { shouldFocus: index === 0 },
    );
  });
  if (fieldDetails.length > 0) return;

  // Detalhe de um campo que não está na tela (ex.: `token` do link) diz mais que a mensagem geral.
  const message = apiError?.details?.[0]?.message ?? apiError?.message ?? FALLBACK_MESSAGE;
  form.setError('root.server', { type: 'server', message });
}

/** Mensagem pt-BR de qualquer erro (para toasts). */
export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : FALLBACK_MESSAGE;
}
