// §12.5 — invitations (coleção de tenant). Token de uso único: só o sha256 é persistido (§11.4).
// Um convite `pending` com `expiresAt` vencido é tratado como expirado; o job `tokens.cleanup`
// (Sprint 7) passa o status para `expired`.
import {
  INVITABLE_ROLES,
  INVITATION_STATUSES,
  type InvitableRole,
  type InvitationStatus,
} from '@mini-saas/shared';
import { model, Schema, type HydratedDocument, type Types } from 'mongoose';

import { createTenantSchema } from '../../base/mongoose/base-schema.js';

export interface Invitation {
  tenantId: Types.ObjectId;
  email: string;
  role: InvitableRole;
  tokenHash: string;
  status: InvitationStatus;
  expiresAt: Date;
  invitedBy: Types.ObjectId;
  acceptedAt: Date | null;
  acceptedUserId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export type InvitationDocument = HydratedDocument<Invitation>;

const invitationSchema = createTenantSchema<Invitation>(
  {
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    role: { type: String, enum: INVITABLE_ROLES, required: true },
    tokenHash: { type: String, required: true, select: false },
    status: { type: String, enum: INVITATION_STATUSES, default: 'pending', required: true },
    expiresAt: { type: Date, required: true },
    invitedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    acceptedAt: { type: Date, default: null },
    acceptedUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { collection: 'invitations', hidden: ['tokenHash'] },
);

invitationSchema.index({ tenantId: 1, status: 1, createdAt: -1, _id: -1 });
// tokens.cleanup (todos os tenants).
invitationSchema.index({ status: 1, expiresAt: 1 });
// Um único convite pendente por email em cada tenant.
invitationSchema.index(
  { tenantId: 1, email: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } },
);
invitationSchema.index({ tokenHash: 1 }, { unique: true });

export const InvitationModel = model<Invitation>('Invitation', invitationSchema);
