// §12.2 — users. Usa o plugin de tenant (queries filtradas pelo tenant do contexto), mas `tenantId`
// não é obrigatório: null apenas para o superadmin. Login/refresh/reset buscam por email como query
// de plataforma (§10.1).
import {
  PLATFORM_ROLES,
  TENANT_ROLES,
  USER_STATUSES,
  type PlatformRole,
  type TenantRole,
  type UserStatus,
} from '@mini-saas/shared';
import { model, Schema, type HydratedDocument, type Types } from 'mongoose';

import { createSchema } from '../../base/mongoose/base-schema.js';
import { tenantPlugin } from '../../base/mongoose/tenant-plugin.js';

export interface User {
  tenantId: Types.ObjectId | null;
  email: string;
  name: string;
  passwordHash: string;
  role: TenantRole | null;
  platformRole: PlatformRole | null;
  status: UserStatus;
  tokenVersion: number;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<User>;

const userSchema = createSchema<User>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', default: null, immutable: true },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: TENANT_ROLES, default: null },
    platformRole: { type: String, enum: PLATFORM_ROLES, default: null },
    status: { type: String, enum: USER_STATUSES, default: 'active', required: true },
    tokenVersion: { type: Number, default: 0, min: 0, select: false },
    lastLoginAt: { type: Date, default: null },
  },
  { collection: 'users', hidden: ['passwordHash', 'tokenVersion'] },
);

userSchema.plugin(tenantPlugin);

// Usuário de tenant tem tenantId + role; o superadmin não tem nenhum dos dois (§12.2).
userSchema.pre('validate', function () {
  const valid =
    this.platformRole === 'superadmin'
      ? this.tenantId === null && this.role === null
      : this.tenantId !== null && this.role !== null;
  if (!valid) this.invalidate('role', 'Combinação de empresa e papel inválida.');
});

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ tenantId: 1, role: 1, status: 1 });
userSchema.index({ tenantId: 1, createdAt: -1, _id: -1 });
userSchema.index({ tenantId: 1, name: 1, _id: 1 });

export const UserModel = model<User>('User', userSchema);
