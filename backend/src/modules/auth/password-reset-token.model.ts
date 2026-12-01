// §12.4 — password_reset_tokens (coleção de plataforma). Token de uso único: só o sha256 é
// persistido e o consumo é atômico (§11.4). O fluxo de reset entra na Sprint 3.
import { model, Schema, type Types } from 'mongoose';

import { createSchema } from '../../base/mongoose/base-schema.js';

export interface PasswordResetToken {
  userId: Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  requestIp: string;
  createdAt: Date;
  updatedAt: Date;
}

const passwordResetTokenSchema = createSchema<PasswordResetToken>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
    requestIp: { type: String, default: '', maxlength: 64 },
  },
  { collection: 'password_reset_tokens', hidden: ['tokenHash'] },
);

passwordResetTokenSchema.index({ tokenHash: 1 }, { unique: true });
passwordResetTokenSchema.index({ userId: 1, createdAt: -1 });
// O registro permanece 1 dia após expirar antes da remoção automática (§12.4).
passwordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 86_400 });

export const PasswordResetTokenModel = model<PasswordResetToken>(
  'PasswordResetToken',
  passwordResetTokenSchema,
);
