// §12.1 — tenants (coleção de plataforma: sem plugin de tenant).
import { TENANT_STATUSES, type TenantStatus } from '@mini-saas/shared';
import {
  model,
  Schema,
  type ClientSession,
  type HydratedDocument,
  type Model,
  type Types,
} from 'mongoose';

import { randomToken } from '../../base/crypto/index.js';
import { createSchema } from '../../base/mongoose/base-schema.js';

export interface Tenant {
  name: string;
  slug: string;
  status: TenantStatus;
  suspendedAt: Date | null;
  settings: { timezone: string };
  createdBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export type TenantDocument = HydratedDocument<Tenant>;

const SLUG_MAX_LENGTH = 60;
const SLUG_MAX_ATTEMPTS = 50;

/** "Café Serra Verde!" → "cafe-serra-verde". */
export function slugify(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/^-+|-+$/g, '');
  return slug || 'empresa';
}

/** Slug livre: `base`, `base-2`, `base-3`... (o índice único continua sendo a garantia final). */
async function generateUniqueSlug(
  tenants: Model<Tenant>,
  name: string,
  session: ClientSession | null,
): Promise<string> {
  const base = slugify(name);
  for (let attempt = 1; attempt <= SLUG_MAX_ATTEMPTS; attempt += 1) {
    const candidate = attempt === 1 ? base : `${base}-${attempt}`;
    if (!(await tenants.exists({ slug: candidate }).session(session))) return candidate;
  }
  return `${base}-${randomToken(6)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')}`;
}

const tenantSchema = createSchema<Tenant>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    slug: {
      type: String,
      required: true,
      immutable: true,
      match: /^[a-z0-9]+(-[a-z0-9]+)*$/,
      maxlength: 80,
    },
    status: { type: String, enum: TENANT_STATUSES, default: 'active', required: true },
    suspendedAt: { type: Date, default: null },
    settings: {
      timezone: { type: String, default: 'America/Sao_Paulo' },
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { collection: 'tenants' },
);

// O slug é gerado do nome na criação, dentro da mesma sessão/transação do documento.
tenantSchema.pre('validate', async function () {
  if (this.isNew && !this.slug) {
    this.slug = await generateUniqueSlug(TenantModel, this.name, this.$session());
  }
});

tenantSchema.index({ slug: 1 }, { unique: true });
tenantSchema.index({ status: 1, createdAt: -1, _id: -1 });
tenantSchema.index({ createdAt: -1, _id: -1 });

export const TenantModel = model<Tenant>('Tenant', tenantSchema);
