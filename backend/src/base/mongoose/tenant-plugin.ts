// §10.3 — isolamento de tenant no ODM. Toda query/aggregate/escrita de um schema de domínio recebe
// o `tenantId` do contexto ALS; sem contexto lança TenantContextError, exceto em modo plataforma
// (`runAsPlatform()` ou `query.setOptions({ platform: true })`).
// Acesso direto a `Model.collection` ignora o plugin e é proibido fora de migrations.
import {
  Types,
  type Aggregate,
  type CallbackError,
  type MongooseQueryMiddleware,
  type Query,
  type Schema,
} from 'mongoose';

import { getContext } from '../context/tenant-context.js';
import { TenantContextError } from '../errors/index.js';

const QUERY_OPS: MongooseQueryMiddleware[] = [
  'find',
  'findOne',
  'countDocuments',
  'findOneAndUpdate',
  'findOneAndDelete',
  'findOneAndReplace',
  'updateOne',
  'updateMany',
  'deleteOne',
  'deleteMany',
  'replaceOne',
  'distinct',
];

const REPLACE_OPS = new Set<string>(['findOneAndReplace', 'replaceOne']);
const UPDATE_OPS = new Set<string>(['findOneAndUpdate', 'updateOne', 'updateMany']);

// `op` existe em runtime, mas não é declarado nos tipos do Mongoose.
type AnyQuery = Query<unknown, unknown> & { op?: string };
type TenantScopedDoc = { tenantId?: unknown };

/** `null` = modo plataforma (sem filtro); caso contrário, o tenant do contexto. */
function resolveTenantId(platformOption = false): string | null {
  const ctx = getContext();
  if (platformOption || ctx?.isPlatform === true) return null;
  if (!ctx?.tenantId) throw new TenantContextError('operação de dados sem tenant no contexto');
  return ctx.tenantId;
}

/** Lê e remove a opção `platform` da query (exclusiva do plugin; não vai para o driver). */
function takePlatformOption(query: AnyQuery): boolean {
  const options = query.getOptions() as Record<string, unknown>;
  const platform = options.platform === true;
  delete options.platform;
  return platform;
}

function assertSameTenant(value: unknown, tenantId: string): void {
  if (value === undefined || value === null) return;
  const same =
    value instanceof Types.ObjectId
      ? value.equals(tenantId)
      : typeof value === 'string' && value === tenantId;
  if (!same) throw new TenantContextError('tenantId divergente do contexto');
}

function applyTenantToDocument(doc: TenantScopedDoc, tenantId: string): void {
  if (doc.tenantId === undefined || doc.tenantId === null) {
    doc.tenantId = new Types.ObjectId(tenantId);
  } else {
    assertSameTenant(doc.tenantId, tenantId);
  }
}

const isTenantPath = (path: string): boolean => path === 'tenantId' || path.startsWith('tenantId.');

/** Detecta `tenantId` em updates (`{ tenantId }`, `{ $set: { tenantId } }`, pipelines). */
function updateTouchesTenant(update: unknown): boolean {
  if (Array.isArray(update)) return update.some(updateTouchesTenant);
  if (!update || typeof update !== 'object') return false;
  return Object.entries(update as Record<string, unknown>).some(([key, value]) => {
    if (isTenantPath(key)) return true;
    return (
      key.startsWith('$') &&
      typeof value === 'object' &&
      value !== null &&
      Object.keys(value).some(isTenantPath)
    );
  });
}

export function tenantPlugin(schema: Schema): void {
  schema.pre(QUERY_OPS, { document: false, query: true }, function (this: AnyQuery) {
    const tenantId = resolveTenantId(takePlatformOption(this));
    if (tenantId === null) return;

    assertSameTenant(this.getFilter().tenantId, tenantId);
    // ObjectId explícito: em `Query.cursor()` o filtro é convertido antes deste hook, e um tenantId
    // em string não casaria com nenhum documento.
    this.where({ tenantId: new Types.ObjectId(tenantId) });

    const op = this.op ?? '';
    if (REPLACE_OPS.has(op)) {
      const replacement = this.getUpdate() as TenantScopedDoc | null;
      if (replacement) applyTenantToDocument(replacement, tenantId);
    } else if (UPDATE_OPS.has(op) && updateTouchesTenant(this.getUpdate())) {
      throw new TenantContextError('tenantId é imutável');
    }
  });

  schema.pre('estimatedDocumentCount', { document: false, query: true }, function (this: AnyQuery) {
    if (resolveTenantId(takePlatformOption(this)) !== null) {
      throw new TenantContextError('estimatedDocumentCount só é permitido em modo plataforma');
    }
  });

  // Aggregate não passa pelo cast do Mongoose: o $match usa ObjectId explícito.
  // $lookup/$unionWith precisam filtrar o tenant no sub-pipeline (use tenantLookup()).
  schema.pre('aggregate', function (this: Aggregate<unknown>) {
    const tenantId = resolveTenantId();
    if (tenantId === null) return;
    this.pipeline().unshift({ $match: { tenantId: new Types.ObjectId(tenantId) } });
  });

  // 'validate' roda antes de 'save' (o tenantId precisa existir para o `required`);
  // 'save' repete a checagem para o caso `validateBeforeSave: false`.
  schema.pre(['validate', 'save'], function (this: TenantScopedDoc) {
    const tenantId = resolveTenantId();
    if (tenantId === null) return;
    applyTenantToDocument(this, tenantId);
  });

  schema.pre('insertMany', function (next: (err?: CallbackError) => void, docs: unknown) {
    try {
      const tenantId = resolveTenantId();
      if (tenantId !== null) {
        const list = (Array.isArray(docs) ? docs : [docs]) as TenantScopedDoc[];
        list.forEach((doc) => applyTenantToDocument(doc, tenantId));
      }
      next();
    } catch (err) {
      next(err as CallbackError);
    }
  });

  schema.pre('bulkWrite', function (next: (err?: CallbackError) => void) {
    try {
      if (resolveTenantId() !== null) {
        throw new TenantContextError('bulkWrite só é permitido em modo plataforma');
      }
      next();
    } catch (err) {
      next(err as CallbackError);
    }
  });
}

interface TenantLookupOptions {
  from: string;
  localField: string;
  foreignField: string;
  as: string;
  pipeline?: Record<string, unknown>[];
}

/** `$lookup` que só enxerga documentos do tenant do contexto (obrigatório entre coleções de domínio). */
export function tenantLookup({
  from,
  localField,
  foreignField,
  as,
  pipeline = [],
}: TenantLookupOptions) {
  const tenantId = resolveTenantId();
  if (tenantId === null) throw new TenantContextError('tenantLookup exige contexto de tenant');
  return {
    $lookup: {
      from,
      localField,
      foreignField,
      pipeline: [{ $match: { tenantId: new Types.ObjectId(tenantId) } }, ...pipeline],
      as,
    },
  };
}
