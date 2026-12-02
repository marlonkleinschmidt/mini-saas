// §14.13 / RF-27 — operação da plataforma (superadmin, sem tenant no contexto). Lê só metadados e
// contagens: o superadmin não acessa dados de domínio dos tenants (§13). Toda leitura de coleção de
// domínio aqui é query de plataforma, permitida em /api/platform/* (§10.3).
import { PLATFORM_TENANT_SORT_FIELDS, QUEUE_NAMES } from '@mini-saas/shared';
import mongoose, { Types, type FilterQuery, type Model } from 'mongoose';

import { runAsPlatform } from '../../base/context/tenant-context.js';
import { NotFoundError } from '../../base/errors/index.js';
import { publishEvent } from '../../base/events/publisher.js';
import { inTransaction } from '../../base/mongoose/transaction.js';
import { buildSort, paginate } from '../../base/pagination/index.js';
import { escapeRegex } from '../../base/utils/regex.js';
import { logger } from '../../core/logger.js';
import { getQueue } from '../../core/queues.js';
import { RefreshTokenModel } from '../auth/refresh-token.model.js';
import { invalidateTenantSession, invalidateUserSession } from '../auth/session-state.js';
import { ProductModel } from '../products/model.js';
import { TenantModel, type Tenant, type TenantDocument } from '../tenants/model.js';
import { toTenantDTO } from '../tenants/service.js';
import { UserModel } from '../users/model.js';

import type {
  Paginated,
  PlatformStatsDTO,
  PlatformTenantDTO,
  PlatformTenantListQuery,
  QueueCountsDTO,
  QueueName,
  TenantStatus,
} from '@mini-saas/shared';

/** Documentos por tenant, só dos tenants informados (índices com prefixo `tenantId`). */
async function countByTenant<T>(
  model: Model<T>,
  tenantIds: Types.ObjectId[],
): Promise<Map<string, number>> {
  // Contagem entre tenants: query de plataforma (§10.3, rota /api/platform/*). O `exec()` precisa
  // rodar dentro do `runAsPlatform` (o Aggregate só executa quando chamado).
  const rows = await runAsPlatform(() =>
    model
      .aggregate<{ _id: Types.ObjectId; count: number }>([
        { $match: { tenantId: { $in: tenantIds } } },
        { $group: { _id: '$tenantId', count: { $sum: 1 } } },
      ])
      .exec(),
  );
  return new Map(rows.map((row) => [row._id.toString(), row.count]));
}

function toPlatformTenantDTO(
  tenant: TenantDocument,
  counts: { users: Map<string, number>; products: Map<string, number> },
): PlatformTenantDTO {
  const id = tenant._id.toString();
  return {
    ...toTenantDTO(tenant),
    suspendedAt: tenant.suspendedAt?.toISOString() ?? null,
    createdAt: tenant.createdAt.toISOString(),
    usersCount: counts.users.get(id) ?? 0,
    productsCount: counts.products.get(id) ?? 0,
  };
}

async function queueCounts(name: QueueName): Promise<QueueCountsDTO> {
  const counts = await getQueue(name).getJobCounts(
    'waiting',
    'prioritized',
    'active',
    'delayed',
    'completed',
    'failed',
  );
  return {
    waiting: (counts.waiting ?? 0) + (counts.prioritized ?? 0),
    active: counts.active ?? 0,
    delayed: counts.delayed ?? 0,
    completed: counts.completed ?? 0,
    failed: counts.failed ?? 0,
  };
}

export const platformService = {
  async listTenants(query: PlatformTenantListQuery): Promise<Paginated<PlatformTenantDTO>> {
    const filter: FilterQuery<Tenant> = { ...(query.status && { status: query.status }) };
    if (query.q) {
      // Operador montado no servidor a partir de texto escapado (sanitizeFilter, §11.9).
      const pattern = mongoose.trusted({ $regex: escapeRegex(query.q), $options: 'i' });
      filter.$or = [{ name: pattern }, { slug: pattern }];
    }
    const result = await paginate(TenantModel, filter, {
      page: query.page,
      pageSize: query.pageSize,
      sort: buildSort(query.sort, PLATFORM_TENANT_SORT_FIELDS, '-createdAt'),
    });
    const ids = result.data.map((tenant) => tenant._id);
    const [users, products] = await Promise.all([
      countByTenant(UserModel, ids),
      countByTenant(ProductModel, ids),
    ]);
    return {
      data: result.data.map((tenant) => toPlatformTenantDTO(tenant, { users, products })),
      meta: result.meta,
    };
  },

  /**
   * RF-27 — suspender bloqueia login e refresh e invalida as sessões abertas: `tokenVersion` de
   * todos os usuários da empresa é incrementado (access tokens) e os refresh tokens são revogados,
   * tudo na mesma transação; depois os caches de sessão caem e os sockets da empresa são
   * desconectados. Reativar só libera novos logins.
   */
  async updateTenantStatus(id: string, status: TenantStatus): Promise<PlatformTenantDTO> {
    const tenantId = new Types.ObjectId(id);
    const { tenant, userIds } = await inTransaction(async (session) => {
      const updated = await TenantModel.findByIdAndUpdate(
        tenantId,
        { $set: { status, suspendedAt: status === 'suspended' ? new Date() : null } },
        { new: true, runValidators: true, session },
      );
      if (!updated) throw new NotFoundError('Empresa', { feminine: true });
      if (status === 'active') return { tenant: updated, userIds: [] as string[] };

      // Usuários de outro tenant, por id do path validado: query de plataforma (§10.3).
      const users = await UserModel.find({ tenantId })
        .select('_id')
        .setOptions({ platform: true })
        .session(session)
        .lean();
      const ids = users.map((user) => user._id);
      await UserModel.updateMany({ tenantId }, { $inc: { tokenVersion: 1 } })
        .setOptions({ platform: true })
        .session(session);
      await RefreshTokenModel.updateMany(
        { userId: mongoose.trusted({ $in: ids }), revokedAt: null },
        { revokedAt: new Date() },
      ).session(session);
      return { tenant: updated, userIds: ids.map((userId) => userId.toString()) };
    });

    await invalidateTenantSession(id);
    if (status === 'suspended') {
      await invalidateUserSession(...userIds);
      await publishEvent({ tenantId: id }, 'session:revoked', { reason: 'tenant_suspended' });
    }
    logger.info({ targetTenantId: id, status }, 'status da empresa alterado pela plataforma');

    const [users, products] = await Promise.all([
      countByTenant(UserModel, [tenantId]),
      countByTenant(ProductModel, [tenantId]),
    ]);
    return toPlatformTenantDTO(tenant, { users, products });
  },

  async stats(): Promise<PlatformStatsDTO> {
    // Totais de toda a plataforma: queries de plataforma (§10.3, rota /api/platform/*).
    const [byStatus, users, products, queueEntries] = await Promise.all([
      TenantModel.aggregate<{ _id: TenantStatus; count: number }>([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      UserModel.countDocuments({ tenantId: mongoose.trusted({ $ne: null }) }).setOptions({
        platform: true,
      }),
      ProductModel.estimatedDocumentCount().setOptions({ platform: true }),
      Promise.all(QUEUE_NAMES.map(async (name) => [name, await queueCounts(name)] as const)),
    ]);
    const tenantCount = (status: TenantStatus) =>
      byStatus.find((row) => row._id === status)?.count ?? 0;
    const active = tenantCount('active');
    const suspended = tenantCount('suspended');
    return {
      tenants: { total: active + suspended, active, suspended },
      users,
      products,
      queues: Object.fromEntries(queueEntries) as Record<QueueName, QueueCountsDTO>,
    };
  },
};

export type PlatformService = typeof platformService;
