// §15.4 — `tokens.cleanup` (a cada hora): convites pendentes vencidos passam a `expired` e refresh
// tokens revogados há mais de 7 dias são apagados (os expirados saem pelo índice TTL). Job de
// plataforma: roda em todos os tenants (contexto `isPlatform` do createProcessor).
import { maintenanceJobSchema } from '@mini-saas/shared';
import mongoose from 'mongoose';

import { createProcessor } from '../../../base/jobs/create-processor.js';
import { logger } from '../../../core/logger.js';
import { RefreshTokenModel } from '../../auth/refresh-token.model.js';
import { InvitationModel } from '../../invitations/model.js';

const REVOKED_RETENTION_MS = 7 * 24 * 3600_000;

export const tokensCleanupProcessor = createProcessor(
  maintenanceJobSchema,
  async () => {
    const now = new Date();
    const invitations = await InvitationModel.updateMany(
      { status: 'pending', expiresAt: mongoose.trusted({ $lte: now }) },
      { $set: { status: 'expired' } },
    );
    const refreshTokens = await RefreshTokenModel.deleteMany({
      revokedAt: mongoose.trusted({ $lt: new Date(now.getTime() - REVOKED_RETENTION_MS) }),
    });
    logger.info(
      {
        expiredInvitations: invitations.modifiedCount,
        deletedRefreshTokens: refreshTokens.deletedCount,
      },
      'limpeza de tokens concluída',
    );
  },
  { scope: 'tenant' },
);
