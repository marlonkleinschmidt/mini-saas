// Mapeamento de usuários para a resposta da API (§14.4). As rotas de equipe entram na Sprint 3.
import type { User } from './model.js';
import type { UserDTO } from '@mini-saas/shared';
import type { Types } from 'mongoose';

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
