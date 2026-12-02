// §14.9 / §18 — media: upload validado por magic bytes, metadados, URLs assinadas e vínculo com
// produtos. Toda query passa pelo plugin de tenant (arquivo de outra empresa → 404). A URL assinada
// vale apenas para o usuário e o tenant que a geraram, até `exp` (§18.3).
import { open, stat } from 'node:fs/promises';
import path from 'node:path';

import {
  PRODUCT_IMAGE_MIME_TYPES,
  type MediaContentQuery,
  type MediaDisposition,
  type MediaDTO,
  type MediaUploadInput,
  type SignedUrlDTO,
} from '@mini-saas/shared';
import { fileTypeFromFile } from 'file-type';
import mongoose, { type ClientSession, type Types } from 'mongoose';

import { getContext } from '../../base/context/tenant-context.js';
import { hmacSign, hmacVerify } from '../../base/crypto/index.js';
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  TenantContextError,
  ValidationError,
} from '../../base/errors/index.js';
import { config, requireConfig } from '../../core/config.js';
import { logger } from '../../core/logger.js';

import { MediaFileModel, type MediaFile, type MediaFileDocument } from './model.js';
import {
  createStorageKey,
  moveIntoStorage,
  removeFile,
  resolveStorageKey,
  sha256File,
} from './storage.js';

import type { AuthContext } from '../../core/middlewares/authenticate.js';

/** Arquivo recebido pelo Multer (só os campos usados aqui). */
export interface UploadedFile {
  path: string;
  originalname: string;
  /** MIME declarado pelo cliente (só conferido em CSV, que não tem magic bytes). */
  mimetype: string;
  size: number;
}

/** Dados para a rota de stream responder o arquivo. */
export interface MediaContent {
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  originalName: string;
  disposition: MediaDisposition;
  /** Segundos até a URL expirar (Cache-Control: private, max-age). */
  maxAgeSeconds: number;
}

// Arredondar `exp` mantém a mesma URL por alguns minutos: o navegador reaproveita a imagem em
// cache entre listagens. A validade fica entre o TTL e TTL + 5 min.
const SIGNED_URL_BUCKET_SECONDS = 300;
const READ_STATUSES = ['active', 'orphan'] as const;
const PRODUCT_IMAGE_TYPES: readonly string[] = PRODUCT_IMAGE_MIME_TYPES;

const unsupportedType = () =>
  new AppError(
    415,
    'UNSUPPORTED_FILE_TYPE',
    'Tipo de arquivo não suportado. Use JPEG, PNG ou WebP.',
  );

// §18.2 — MIME declarado aceito para CSV e trecho inicial conferido como texto UTF-8.
const CSV_DECLARED_TYPES: readonly string[] = ['text/csv', 'application/vnd.ms-excel'];
const CSV_SNIFF_BYTES = 64 * 1024;

const invalidCsv = (message: string) => new AppError(415, 'UNSUPPORTED_FILE_TYPE', message);

/** UTF-8 válido e sem bytes nulos nos primeiros 64 KB (um caractere cortado no fim é tolerado). */
async function looksLikeUtf8Text(filePath: string): Promise<boolean> {
  const handle = await open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(CSV_SNIFF_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, CSV_SNIFF_BYTES, 0);
    const head = buffer.subarray(0, bytesRead);
    if (head.includes(0)) return false;
    new TextDecoder('utf-8', { fatal: true }).decode(head, { stream: true });
    return true;
  } catch (err) {
    if (err instanceof TypeError) return false;
    throw err;
  } finally {
    await handle.close();
  }
}

const invalidLink = () => new ForbiddenError('Este link expirou ou é inválido.');

const imageNotFound = () =>
  new ValidationError([{ field: 'imageFileId', message: 'Imagem não encontrada.' }]);

export function toMediaDTO(media: MediaFileDocument): MediaDTO {
  return {
    id: media._id.toString(),
    originalName: media.originalName,
    mimeType: media.mimeType,
    sizeBytes: media.sizeBytes,
    kind: media.kind,
    visibility: media.visibility,
    createdAt: media.createdAt.toISOString(),
  };
}

/** Nome exibido/baixado: sem caminho, sem caracteres de controle, até 200 caracteres. */
export function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const clean = base
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}"<>|:*?]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean || /^\.+$/.test(clean)) return 'arquivo';
  if (clean.length <= 200) return clean;
  const ext = path.extname(clean).slice(0, 10);
  return clean.slice(0, 200 - ext.length) + ext;
}

/** `Content-Disposition` com `filename` ASCII de fallback e `filename*` UTF-8 (RFC 6266/5987). */
export function contentDisposition(type: MediaDisposition, fileName: string): string {
  const ascii = fileName
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\x20-\x7e]|["\\]/g, '_');
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/** Tenant e usuário do contexto ALS (requisição autenticada ou job restaurado). */
function sessionScope(): { tenantId: string; userId: string } {
  const ctx = getContext();
  if (!ctx?.tenantId || !ctx.userId) {
    throw new TenantContextError('URL assinada exige tenant e usuário no contexto');
  }
  return { tenantId: ctx.tenantId, userId: ctx.userId };
}

const signaturePayload = (
  mediaId: string,
  tenantId: string,
  userId: string,
  exp: number,
  disposition: MediaDisposition,
) => `${mediaId}.${tenantId}.${userId}.${exp}.${disposition}`;

/** §18.3 — `private` = dono do arquivo + owner/admin. */
function canRead(auth: AuthContext, media: Pick<MediaFile, 'visibility' | 'ownerId'>): boolean {
  return (
    media.visibility === 'tenant' ||
    media.ownerId.equals(auth.userId) ||
    auth.role === 'owner' ||
    auth.role === 'admin'
  );
}

export class MediaService {
  /** §18.2 — magic bytes → sha256 → move atômico → registro. Falha em qualquer etapa não deixa arquivo. */
  async upload(
    auth: AuthContext,
    file: UploadedFile | undefined,
    input: MediaUploadInput,
  ): Promise<MediaDTO> {
    if (!file) throw new ValidationError([{ field: 'file', message: 'Selecione um arquivo.' }]);
    const tenantId = auth.tenantId;
    if (!tenantId) throw new ForbiddenError();

    const detected = await fileTypeFromFile(file.path);
    if (!detected || !PRODUCT_IMAGE_TYPES.includes(detected.mime)) throw unsupportedType();

    const media = await this.persist(file.path, {
      tenantId,
      ownerId: auth.userId,
      extension: detected.ext,
      originalName: sanitizeFileName(file.originalname),
      mimeType: detected.mime,
      sizeBytes: file.size,
      kind: input.kind,
      visibility: 'tenant',
      // Fica órfão até ser vinculado a um produto (upload abandonado é limpo pelo job).
      status: 'orphan',
    });
    return toMediaDTO(media);
  }

  /**
   * §18.2 — CSV de importação (sem magic bytes): extensão `.csv`, MIME declarado, UTF-8 válido nos
   * primeiros 64 KB e sem bytes nulos. Privado de quem enviou e `orphan` desde o início: o arquivo só
   * serve ao job de importação e é apagado pela limpeza de órfãos depois de 24 h.
   */
  async storeImport(
    auth: AuthContext,
    file: UploadedFile | undefined,
  ): Promise<{ id: string; originalName: string; sha256: string }> {
    if (!file) throw new ValidationError([{ field: 'file', message: 'Selecione um arquivo CSV.' }]);
    const tenantId = auth.tenantId;
    if (!tenantId) throw new ForbiddenError();

    const originalName = sanitizeFileName(file.originalname);
    if (
      path.extname(originalName).toLowerCase() !== '.csv' ||
      !CSV_DECLARED_TYPES.includes(file.mimetype)
    ) {
      throw invalidCsv('Tipo de arquivo não suportado. Envie um arquivo .csv.');
    }
    if (!(await looksLikeUtf8Text(file.path))) {
      throw invalidCsv('O arquivo precisa ser um CSV de texto em UTF-8.');
    }

    const media = await this.persist(file.path, {
      tenantId,
      ownerId: auth.userId,
      extension: 'csv',
      originalName,
      mimeType: 'text/csv',
      sizeBytes: file.size,
      kind: 'import',
      visibility: 'private',
      status: 'orphan',
    });
    return { id: media._id.toString(), originalName, sha256: media.sha256 };
  }

  /**
   * §20.1 — relatório gerado no worker (contexto do job): privado do solicitante e `active` (não é
   * apagado pela limpeza de órfãos).
   */
  async storeReport(tmpPath: string, originalName: string): Promise<Types.ObjectId> {
    const { tenantId, userId } = sessionScope();
    const { size } = await stat(tmpPath);
    const media = await this.persist(tmpPath, {
      tenantId,
      ownerId: userId,
      extension: 'pdf',
      originalName: sanitizeFileName(originalName),
      mimeType: 'application/pdf',
      sizeBytes: size,
      kind: 'report',
      visibility: 'private',
      status: 'active',
    });
    return media._id;
  }

  /** Arquivo de importação do job (tenant do contexto); `null` se não existe mais. */
  async findImportFile(id: string): Promise<string | null> {
    const media = await MediaFileModel.findOne({
      _id: id,
      kind: 'import',
      status: mongoose.trusted({ $in: READ_STATUSES }),
    });
    return media ? resolveStorageKey(media.storageKey) : null;
  }

  /** O arquivo ainda está disponível (tenant do contexto)? */
  async isAvailable(id: string): Promise<boolean> {
    const media = await MediaFileModel.exists({
      _id: id,
      status: mongoose.trusted({ $in: READ_STATUSES }),
    });
    return media !== null;
  }

  async getById(auth: AuthContext, id: string): Promise<MediaDTO> {
    return toMediaDTO(await this.findReadable(auth, id));
  }

  async createSignedUrl(
    auth: AuthContext,
    id: string,
    disposition: MediaDisposition,
  ): Promise<SignedUrlDTO> {
    const media = await this.findReadable(auth, id);
    return this.signContentUrl(media._id.toString(), disposition);
  }

  /**
   * URL de conteúdo assinada para o tenant/usuário do contexto. Não consulta o banco: quem chama
   * garante que o arquivo pertence ao tenant (ex.: `imageFileId` de um produto já carregado).
   */
  signContentUrl(mediaId: string, disposition: MediaDisposition = 'inline'): SignedUrlDTO {
    const { tenantId, userId } = sessionScope();
    const now = Math.floor(Date.now() / 1000);
    const exp =
      Math.ceil((now + config.MEDIA_SIGNED_URL_TTL_SECONDS) / SIGNED_URL_BUCKET_SECONDS) *
      SIGNED_URL_BUCKET_SECONDS;
    const sig = hmacSign(
      requireConfig('MEDIA_SIGNING_SECRET'),
      signaturePayload(mediaId, tenantId, userId, exp, disposition),
    );
    const params = new URLSearchParams({ exp: String(exp), disp: disposition, sig });
    return {
      url: `/api/media/${mediaId}/content?${params.toString()}`,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  /** §18.3 — assinatura válida e não expirada do mesmo usuário/tenant da sessão, e permissão de leitura. */
  async resolveContent(
    auth: AuthContext,
    id: string,
    query: MediaContentQuery,
  ): Promise<MediaContent> {
    if (!auth.tenantId) throw invalidLink();
    const validSignature = hmacVerify(
      requireConfig('MEDIA_SIGNING_SECRET'),
      signaturePayload(id, auth.tenantId, auth.userId, query.exp, query.disp),
      query.sig,
    );
    const now = Math.floor(Date.now() / 1000);
    if (!validSignature || query.exp <= now) throw invalidLink();

    const media = await this.findReadable(auth, id);
    return {
      storageKey: media.storageKey,
      mimeType: media.mimeType,
      sizeBytes: media.sizeBytes,
      originalName: media.originalName,
      disposition: query.disp,
      maxAgeSeconds: query.exp - now,
    };
  }

  /** Dono do arquivo ou owner/admin; arquivo vinculado a algum registro não pode ser excluído. */
  async remove(auth: AuthContext, id: string): Promise<void> {
    const media = await this.findReadable(auth, id);
    if (!media.ownerId.equals(auth.userId) && auth.role !== 'owner' && auth.role !== 'admin') {
      throw new ForbiddenError();
    }
    // Condição atômica: um vínculo criado entre a leitura e a escrita impede a exclusão.
    const deleted = await MediaFileModel.findOneAndUpdate(
      {
        _id: id,
        status: mongoose.trusted({ $in: READ_STATUSES }),
        'refs.0': mongoose.trusted({ $exists: false }),
      },
      { $set: { status: 'deleted' } },
      { new: true },
    );
    if (!deleted) throw new ConflictError('Este arquivo está em uso e não pode ser excluído.');
    try {
      await removeFile(resolveStorageKey(deleted.storageKey));
    } catch (err) {
      // O registro já está `deleted` (inacessível); o arquivo restante é só espaço em disco.
      logger.error({ err, mediaId: id }, 'falha ao remover arquivo do disco');
    }
  }

  /** §18.4 — vincula uma imagem de produto (do mesmo tenant) e a marca como ativa. */
  async attachToProduct(
    fileId: Types.ObjectId | string,
    productId: Types.ObjectId,
    session: ClientSession,
  ): Promise<void> {
    const media = await MediaFileModel.findOneAndUpdate(
      {
        _id: fileId,
        kind: 'product_image',
        visibility: 'tenant',
        status: mongoose.trusted({ $in: READ_STATUSES }),
      },
      { $addToSet: { refs: { model: 'Product', id: productId } }, $set: { status: 'active' } },
      { new: true, session },
    );
    if (!media) throw imageNotFound();
  }

  /** §18.4 — remove o vínculo; sem vínculos restantes o arquivo vira `orphan`. */
  async detachFromProduct(
    fileId: Types.ObjectId,
    productId: Types.ObjectId,
    session: ClientSession,
  ): Promise<void> {
    await MediaFileModel.updateOne(
      { _id: fileId },
      { $pull: { refs: { model: 'Product', id: productId } } },
      { session },
    );
    await MediaFileModel.updateOne(
      { _id: fileId, status: 'active', refs: mongoose.trusted({ $size: 0 }) },
      { $set: { status: 'orphan' } },
      { session },
    );
  }

  /** sha256 → move atômico para o destino final → registro; sem registro, o arquivo é removido. */
  private async persist(
    tmpPath: string,
    file: Omit<
      MediaFile,
      'tenantId' | 'ownerId' | 'storageKey' | 'sha256' | 'refs' | 'createdAt' | 'updatedAt'
    > & {
      tenantId: string;
      ownerId: string;
      extension: string;
    },
  ): Promise<MediaFileDocument> {
    const { extension, ...fields } = file;
    const sha256 = await sha256File(tmpPath);
    const storageKey = createStorageKey(file.tenantId, extension);
    await moveIntoStorage(tmpPath, storageKey);
    try {
      return await MediaFileModel.create({ ...fields, storageKey, sha256 });
    } catch (err) {
      await removeFile(resolveStorageKey(storageKey));
      throw err;
    }
  }

  private async findReadable(auth: AuthContext, id: string): Promise<MediaFileDocument> {
    const media = await MediaFileModel.findOne({
      _id: id,
      status: mongoose.trusted({ $in: READ_STATUSES }),
    });
    if (!media) throw new NotFoundError('Arquivo');
    if (!canRead(auth, media)) throw new ForbiddenError();
    return media;
  }
}

export const mediaService = new MediaService();
