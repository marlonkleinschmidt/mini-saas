// §12.7 — media_files (coleção de tenant). O arquivo fica em MEDIA_ROOT/{storageKey}; o nome
// original é só metadado (nunca compõe o caminho). Sem `refs` o arquivo fica `orphan` e o job
// `media.orphans-cleanup` (Sprint 7) o remove depois de 24 h (§18.4).
import {
  MEDIA_KINDS,
  MEDIA_STATUSES,
  MEDIA_VISIBILITIES,
  type MediaKind,
  type MediaStatus,
  type MediaVisibility,
} from '@mini-saas/shared';
import { model, Schema, type HydratedDocument, type Types } from 'mongoose';

import { createTenantSchema } from '../../base/mongoose/base-schema.js';

export const MEDIA_REF_MODELS = ['Product'] as const;
export type MediaRefModel = (typeof MEDIA_REF_MODELS)[number];

export interface MediaRef {
  model: MediaRefModel;
  id: Types.ObjectId;
}

export interface MediaFile {
  tenantId: Types.ObjectId;
  ownerId: Types.ObjectId;
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  kind: MediaKind;
  visibility: MediaVisibility;
  refs: MediaRef[];
  status: MediaStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type MediaFileDocument = HydratedDocument<MediaFile>;

/** `{tenantId}/{yyyy}/{mm}/{uuid}.{ext}` — conferido também antes de qualquer acesso ao disco. */
export const STORAGE_KEY_PATTERN =
  /^[0-9a-f]{24}\/\d{4}\/\d{2}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{1,8}$/;

const mediaFileSchema = createTenantSchema<MediaFile>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    storageKey: { type: String, required: true, immutable: true, match: STORAGE_KEY_PATTERN },
    originalName: { type: String, required: true, maxlength: 200 },
    mimeType: { type: String, required: true, maxlength: 100 },
    sizeBytes: { type: Number, required: true, min: 0, validate: Number.isInteger },
    sha256: { type: String, required: true, match: /^[0-9a-f]{64}$/ },
    kind: { type: String, enum: MEDIA_KINDS, required: true, immutable: true },
    visibility: { type: String, enum: MEDIA_VISIBILITIES, required: true },
    refs: {
      type: [
        {
          _id: false,
          model: { type: String, enum: MEDIA_REF_MODELS, required: true },
          id: { type: Schema.Types.ObjectId, required: true },
        },
      ],
      default: [],
    },
    status: { type: String, enum: MEDIA_STATUSES, default: 'orphan', required: true },
  },
  { collection: 'media_files' },
);

mediaFileSchema.index({ tenantId: 1, ownerId: 1, createdAt: -1 });
mediaFileSchema.index({ tenantId: 1, kind: 1, createdAt: -1 });
// media.orphans-cleanup (todos os tenants).
mediaFileSchema.index({ status: 1, updatedAt: 1 });
mediaFileSchema.index({ tenantId: 1, 'refs.id': 1 });

export const MediaFileModel = model<MediaFile>('MediaFile', mediaFileSchema);
