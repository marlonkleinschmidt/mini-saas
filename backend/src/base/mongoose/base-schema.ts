// §12 — convenções de todos os schemas: timestamps UTC, strict 'throw', toJSON com `id` string
// e sem `_id`/`__v`. Coleções em snake_case plural (sempre informar `collection`).
import { Schema, type SchemaDefinition, type SchemaOptions } from 'mongoose';

import { tenantPlugin } from './tenant-plugin.js';

// Opções liberadas aos módulos; toJSON, strict e versionKey são fixos.
type BaseSchemaOptions = Pick<SchemaOptions, 'timestamps' | '_id'> & {
  collection: string;
  /** Campos sensíveis removidos do toJSON (§11.9), além de `select: false` no campo. */
  hidden?: readonly string[];
};

export function createSchema<TDoc>(
  definition: SchemaDefinition<TDoc>,
  { hidden = [], ...options }: BaseSchemaOptions,
) {
  const schema = new Schema<TDoc>(definition, {
    timestamps: true,
    strict: 'throw',
    versionKey: false,
    ...options,
  });
  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform: (_doc: unknown, ret: Record<string, unknown>) => {
      delete ret._id;
      for (const field of hidden) delete ret[field];
      return ret;
    },
  });
  return schema;
}

/** Schema de domínio (§10.1): `tenantId` obrigatório, imutável e filtrado pelo plugin de tenant. */
export function createTenantSchema<TDoc extends { tenantId: unknown }>(
  definition: SchemaDefinition<Omit<TDoc, 'tenantId'>>,
  options: BaseSchemaOptions,
) {
  const schema = createSchema<TDoc>(
    {
      tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, immutable: true },
      ...definition,
    } as SchemaDefinition<TDoc>,
    options,
  );
  schema.plugin(tenantPlugin);
  return schema;
}
