import { z } from 'zod';

// §12.7 / §14.9 / §18 — arquivos. O conteúdo nunca é servido estaticamente: só pela rota de stream
// com URL assinada + sessão do mesmo usuário.
export const MEDIA_KINDS = ['product_image', 'report', 'import'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

/** `private` = dono do arquivo + owner/admin. */
export const MEDIA_VISIBILITIES = ['tenant', 'private'] as const;
export type MediaVisibility = (typeof MEDIA_VISIBILITIES)[number];

export const MEDIA_STATUSES = ['active', 'orphan', 'deleted'] as const;
export type MediaStatus = (typeof MEDIA_STATUSES)[number];

export const MEDIA_DISPOSITIONS = ['inline', 'attachment'] as const;
export type MediaDisposition = (typeof MEDIA_DISPOSITIONS)[number];

// §18.2 — MIME real (magic bytes) aceito para imagens de produto. SVG e HTML nunca são aceitos.
export const PRODUCT_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

// POST /api/media (multipart): campo `file` + `kind`. Relatórios e importações são criados pelo
// worker/rota de importação, não por este upload.
export const mediaUploadSchema = z
  .object({ kind: z.enum(['product_image'], 'Tipo de arquivo inválido.') })
  .strict();

// GET /api/media/:id/signed-url
export const mediaSignedUrlQuerySchema = z
  .object({ disposition: z.enum(MEDIA_DISPOSITIONS).default('inline') })
  .strict();

// GET /api/media/:id/content?exp&disp&sig (§18.3) — assinatura HMAC-SHA256 em base64url.
export const mediaContentQuerySchema = z
  .object({
    exp: z.coerce.number().int().positive(),
    disp: z.enum(MEDIA_DISPOSITIONS),
    sig: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  })
  .strict();

export type MediaUploadInput = z.infer<typeof mediaUploadSchema>;
export type MediaSignedUrlQuery = z.infer<typeof mediaSignedUrlQuerySchema>;
export type MediaContentQuery = z.infer<typeof mediaContentQuerySchema>;
