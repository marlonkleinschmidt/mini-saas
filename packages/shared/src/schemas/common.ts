import { z } from 'zod';

// §11.9 — ids validados antes do service (inexistente ou de outro tenant → 404 no backend).
export const objectIdSchema = z.string().regex(/^[0-9a-f]{24}$/i, 'Identificador inválido.');

// Parâmetro de rota `/:id`.
export const idParamsSchema = z.object({ id: objectIdSchema }).strict();
export type IdParams = z.infer<typeof idParamsSchema>;

// D-06 — email é o login (único global): sempre normalizado em minúsculas.
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Informe um email válido.').max(254, 'Use no máximo 254 caracteres.'));

// §11.3 — política de senha: 8–128 caracteres, ao menos 1 letra e 1 número.
export const passwordSchema = z
  .string()
  .min(8, 'A senha deve ter ao menos 8 caracteres.')
  .max(128, 'A senha deve ter no máximo 128 caracteres.')
  .regex(/\p{L}/u, 'A senha deve conter ao menos uma letra.')
  .regex(/\d/, 'A senha deve conter ao menos um número.');

// §12.2 — nome de pessoa.
export const personNameSchema = z
  .string()
  .trim()
  .min(2, 'Use ao menos 2 caracteres.')
  .max(120, 'Use no máximo 120 caracteres.');

// §11.4 — token de uso único (32 bytes em base64url) enviado por email.
export const oneTimeTokenSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/, 'Link inválido ou expirado.');
