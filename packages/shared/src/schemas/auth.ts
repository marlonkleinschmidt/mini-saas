import { z } from 'zod';

import { emailSchema, oneTimeTokenSchema, passwordSchema, personNameSchema } from './common.js';
import { tenantNameSchema } from './tenants.js';

// §14.4 — entradas de autenticação. Todas `.strict()` (campos extras → 400) e sem `tenantId` (§10.2).

// No login a política de senha não se aplica (senhas antigas continuam válidas).
const currentPasswordSchema = z
  .string()
  .min(1, 'Informe a senha.')
  .max(128, 'A senha deve ter no máximo 128 caracteres.');

export const registerSchema = z
  .object({
    companyName: tenantNameSchema,
    name: personNameSchema,
    email: emailSchema,
    password: passwordSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    password: currentPasswordSchema,
  })
  .strict();

export const forgotPasswordSchema = z.object({ email: emailSchema }).strict();

export const resetPasswordSchema = z
  .object({
    token: oneTimeTokenSchema,
    newPassword: passwordSchema,
  })
  .strict();

export const acceptInvitationSchema = z
  .object({
    token: oneTimeTokenSchema,
    name: personNameSchema,
    password: passwordSchema,
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: currentPasswordSchema,
    newPassword: passwordSchema,
  })
  .strict()
  .refine((input) => input.newPassword !== input.currentPassword, {
    path: ['newPassword'],
    message: 'A nova senha deve ser diferente da atual.',
  });

export const updateProfileSchema = z.object({ name: personNameSchema }).strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
