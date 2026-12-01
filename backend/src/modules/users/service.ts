// §14.6 / §13 — equipe do tenant. Todas as queries passam pelo plugin de tenant (usuário de outro
// tenant → 404). Regras de instância: ninguém altera o próprio papel nem se desativa; admin só
// desativa `member`; sempre resta ao menos um owner ativo (RF-10).
import { USER_SORT_FIELDS } from '@mini-saas/shared';
import mongoose, { type ClientSession, type FilterQuery, type Types } from 'mongoose';

import { ConflictError, ForbiddenError, NotFoundError } from '../../base/errors/index.js';
import { inTransaction } from '../../base/mongoose/transaction.js';
import { buildSort, paginate } from '../../base/pagination/index.js';
import { invalidateUserSession } from '../auth/session-state.js';
import { revokeRefreshTokens } from '../auth/sessions.js';

import { UserModel, type User, type UserDocument } from './model.js';

import type { AuthContext } from '../../core/middlewares/authenticate.js';
import type { Paginated, TenantRole, UserDTO, UserListQuery, UserStatus } from '@mini-saas/shared';

type UserLike = Pick<
  User,
  'name' | 'email' | 'role' | 'platformRole' | 'status' | 'lastLoginAt' | 'createdAt'
> & { _id: Types.ObjectId };

/** Nunca inclui passwordHash nem tokenVersion (§11.9). */
export function toUserDTO(user: UserLike): UserDTO {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    platformRole: user.platformRole,
    status: user.status,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const lastOwnerError = () =>
  new ConflictError('A empresa precisa de ao menos um proprietário ativo.');

function assertNotSelf(auth: AuthContext, userId: string, message: string): void {
  if (auth.userId === userId) throw new ForbiddenError(message);
}

/** RF-10 — conferido dentro da transação, depois da escrita (cobre alterações concorrentes). */
async function assertActiveOwnerRemains(session: ClientSession): Promise<void> {
  const owners = await UserModel.countDocuments({ role: 'owner', status: 'active' }).session(
    session,
  );
  if (owners === 0) throw lastOwnerError();
}

export class UsersService {
  async list(query: UserListQuery): Promise<Paginated<UserDTO>> {
    const filter: FilterQuery<User> = {
      ...(query.role && { role: query.role }),
      ...(query.status && { status: query.status }),
    };
    if (query.q) {
      // Operadores montados no servidor a partir de texto escapado (sanitizeFilter, §11.9).
      const pattern = mongoose.trusted({ $regex: escapeRegex(query.q), $options: 'i' });
      filter.$or = [{ name: pattern }, { email: pattern }];
    }
    const result = await paginate(UserModel, filter, {
      page: query.page,
      pageSize: query.pageSize,
      sort: buildSort(query.sort, USER_SORT_FIELDS, 'name'),
    });
    return { data: result.data.map(toUserDTO), meta: result.meta };
  }

  async getById(id: string): Promise<UserDTO> {
    return toUserDTO(await this.findOrFail(id));
  }

  /** Somente owner (`users:update_role`). */
  async updateRole(auth: AuthContext, id: string, role: TenantRole): Promise<UserDTO> {
    assertNotSelf(auth, id, 'Você não pode alterar o próprio papel.');
    const user = await inTransaction(async (session) => {
      const updated = await UserModel.findOneAndUpdate(
        { _id: id },
        { $set: { role } },
        { new: true, runValidators: true, session },
      );
      if (!updated) throw new NotFoundError('Usuário');
      if (role !== 'owner') await assertActiveOwnerRemains(session);
      return updated;
    });
    await invalidateUserSession(id);
    return toUserDTO(user);
  }

  /** Owner (qualquer papel) ou admin (apenas `member`). Desativar encerra todas as sessões. */
  async updateStatus(auth: AuthContext, id: string, status: UserStatus): Promise<UserDTO> {
    assertNotSelf(auth, id, 'Você não pode alterar o próprio status.');
    const target = await this.findOrFail(id);
    if (auth.role !== 'owner' && target.role !== 'member') {
      throw new ForbiddenError('Administradores só podem ativar ou desativar membros.');
    }

    const user = await inTransaction(async (session) => {
      const updated = await UserModel.findOneAndUpdate(
        // O papel conferido acima não pode ter mudado entre a leitura e a escrita.
        { _id: id, role: target.role },
        status === 'disabled'
          ? { $set: { status }, $inc: { tokenVersion: 1 } }
          : { $set: { status } },
        { new: true, runValidators: true, session },
      );
      if (!updated) throw new ConflictError('O usuário foi alterado. Atualize a página.');
      if (status === 'disabled') await assertActiveOwnerRemains(session);
      return updated;
    });

    if (status === 'disabled') await revokeRefreshTokens(id);
    await invalidateUserSession(id);
    return toUserDTO(user);
  }

  private async findOrFail(id: string): Promise<UserDocument> {
    const user = await UserModel.findOne({ _id: id });
    if (!user) throw new NotFoundError('Usuário');
    return user;
  }
}

export const usersService = new UsersService();
