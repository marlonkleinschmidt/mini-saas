// Revogação de sessões (refresh tokens). Quem revoga também incrementa `tokenVersion` do usuário
// (invalida os access tokens, §11.1) e chama `invalidateUserSession` — normalmente na mesma escrita
// que muda a senha ou o status.
import mongoose from 'mongoose';

import { sha256 } from '../../base/crypto/index.js';

import { RefreshTokenModel } from './refresh-token.model.js';

/** Revoga os refresh tokens ativos do usuário, exceto (opcionalmente) os da sessão atual. */
export async function revokeRefreshTokens(
  userId: string,
  { exceptFamilyId }: { exceptFamilyId?: string } = {},
): Promise<void> {
  await RefreshTokenModel.updateMany(
    {
      userId,
      revokedAt: null,
      ...(exceptFamilyId && { familyId: mongoose.trusted({ $ne: exceptFamilyId }) }),
    },
    { revokedAt: new Date() },
  );
}

/** Família (sessão do CSRF, D-20) de um refresh token válido; `null` se inválido/revogado/vencido. */
export async function findActiveRefreshFamily(rawRefreshToken: string): Promise<string | null> {
  const record = await RefreshTokenModel.findOne({
    tokenHash: sha256(rawRefreshToken),
    revokedAt: null,
    expiresAt: mongoose.trusted({ $gt: new Date() }),
  })
    .select('familyId')
    .lean();
  return record?.familyId ?? null;
}
