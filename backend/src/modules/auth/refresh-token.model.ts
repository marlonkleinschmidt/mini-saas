// §12.3 — refresh_tokens (coleção de plataforma). Só o sha256 do token é persistido; tokens da mesma
// sessão compartilham a `familyId` (reuso de um token revogado revoga a família inteira, §11.2).
import { model, Schema, type Types } from 'mongoose';

import { createSchema } from '../../base/mongoose/base-schema.js';

export interface RefreshToken {
  userId: Types.ObjectId;
  tenantId: Types.ObjectId | null;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedByHash: string | null;
  userAgent: string;
  ip: string;
  createdAt: Date;
  updatedAt: Date;
}

const refreshTokenSchema = createSchema<RefreshToken>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', default: null },
    tokenHash: { type: String, required: true },
    familyId: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    replacedByHash: { type: String, default: null },
    userAgent: { type: String, default: '', maxlength: 512 },
    ip: { type: String, default: '', maxlength: 64 },
  },
  { collection: 'refresh_tokens', hidden: ['tokenHash', 'replacedByHash'] },
);

refreshTokenSchema.index({ tokenHash: 1 }, { unique: true });
refreshTokenSchema.index({ userId: 1, revokedAt: 1 });
refreshTokenSchema.index({ familyId: 1 });
// tokens.cleanup.
refreshTokenSchema.index({ revokedAt: 1 });
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshTokenModel = model<RefreshToken>('RefreshToken', refreshTokenSchema);
