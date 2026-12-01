import { z } from 'zod';

import { INVITABLE_ROLES, INVITATION_STATUSES } from '../constants/roles.js';

import { emailSchema, oneTimeTokenSchema } from './common.js';
import { listQuerySchema } from './pagination.js';

// §14.7 — convites. O tenant vem sempre da sessão (§10.2).
export const createInvitationSchema = z
  .object({
    email: emailSchema,
    role: z.enum(INVITABLE_ROLES, 'Escolha um papel válido.'),
  })
  .strict();

export const invitationListQuerySchema = listQuerySchema
  .pick({ page: true, pageSize: true })
  .extend({ status: z.enum(INVITATION_STATUSES).optional() })
  .strict();

// §14.4 — GET /api/auth/invitations/:token (prévia pública do convite).
export const invitationTokenParamsSchema = z.object({ token: oneTimeTokenSchema }).strict();

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
export type InvitationListQuery = z.infer<typeof invitationListQuerySchema>;
export type InvitationTokenParams = z.infer<typeof invitationTokenParamsSchema>;
