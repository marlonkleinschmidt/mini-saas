// Regras de tenant. A coleção é de plataforma (sem plugin): o acesso por id vem sempre do JWT
// verificado ou de fluxos de plataforma, nunca de entrada do cliente.
import { TenantModel, type Tenant, type TenantDocument } from './model.js';

import type { TenantDTO } from '@mini-saas/shared';
import type { ClientSession, Types } from 'mongoose';

type TenantLike = Pick<Tenant, 'name' | 'slug' | 'status'> & { _id: Types.ObjectId };

export function toTenantDTO(tenant: TenantLike): TenantDTO {
  return { id: tenant._id.toString(), name: tenant.name, slug: tenant.slug, status: tenant.status };
}

export const tenantsService = {
  /** Cria o tenant com slug único gerado do nome (§12.1); `createdBy` = usuário owner. */
  async create(
    input: { name: string; createdBy: Types.ObjectId },
    session: ClientSession,
  ): Promise<TenantDocument> {
    const [tenant] = await TenantModel.create([input], { session });
    return tenant!;
  },

  async findById(id: string | Types.ObjectId): Promise<TenantDocument | null> {
    return TenantModel.findById(id);
  },
};
