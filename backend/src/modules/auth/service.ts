// §11 / §14.4 — autenticação: senhas argon2id, access token JWT, refresh opaco com rotação e
// detecção de reuso, sessões revogáveis. Buscas de plataforma (sem tenant no contexto) só onde a
// §10.3 permite — login/refresh — ou sobre o próprio superadmin autenticado, sempre comentadas.
import { randomUUID } from 'node:crypto';

import argon2 from 'argon2';
import mongoose, { Types, type ClientSession } from 'mongoose';

import { getContext, runWithContext } from '../../base/context/tenant-context.js';
import { randomToken, sha256 } from '../../base/crypto/index.js';
import { ForbiddenError, UnauthorizedError, ValidationError } from '../../base/errors/index.js';
import { refreshTokenTtlMs } from '../../core/config.js';
import { logger } from '../../core/logger.js';
import { ANONYMOUS_CSRF_SESSION, createCsrfToken } from '../../core/middlewares/csrf.js';
import { permissionsFor } from '../../core/permissions.js';
import { tenantsService, toTenantDTO } from '../tenants/service.js';
import { UserModel, type User, type UserDocument } from '../users/model.js';
import { toUserDTO } from '../users/service.js';

import { RefreshTokenModel } from './refresh-token.model.js';
import { invalidateUserSession } from './session-state.js';
import { signAccessToken } from './tokens.js';

import type { SessionCookies } from './cookies.js';
import type { AuthContext } from '../../core/middlewares/authenticate.js';
import type { TenantDocument } from '../tenants/model.js';
import type {
  AuthSessionDTO,
  ChangePasswordInput,
  LoginInput,
  MeDTO,
  RegisterInput,
  UpdateProfileInput,
  UserDTO,
} from '@mini-saas/shared';

// §11.3 — argon2id; hash/verify rodam no thread pool do libuv (não bloqueiam o event loop).
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export interface RequestMeta {
  ip: string;
  userAgent: string;
}

export interface AuthResult {
  session: AuthSessionDTO;
  cookies: SessionCookies;
}

type TokenSubject = Pick<User, 'tenantId' | 'role' | 'platformRole' | 'tokenVersion'> & {
  _id: Types.ObjectId;
};

export const hashPassword = (password: string) => argon2.hash(password, ARGON2_OPTIONS);

async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

// Login de email inexistente também verifica um hash: o tempo de resposta não revela contas (§11.3).
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword(randomToken()));

const invalidCredentials = () =>
  new UnauthorizedError('Email ou senha inválidos.', 'INVALID_CREDENTIALS');
const tenantSuspended = () =>
  new ForbiddenError('O acesso desta empresa está suspenso.', 'TENANT_SUSPENDED');

/**
 * Operação sobre o próprio usuário autenticado. Com tenant, o plugin filtra pelo tenant do
 * contexto; o superadmin não tem tenant, então a leitura pelo próprio id é de plataforma.
 */
const selfScope = (auth: AuthContext) => ({ platform: auth.tenantId === null });

const toSessionDTO = (user: UserDocument, tenant: TenantDocument | null): AuthSessionDTO => ({
  user: toUserDTO(user),
  tenant: tenant && toTenantDTO(tenant),
});

/** Executa `work` em transação (repetida pelo driver em erros transitórios) e devolve o resultado. */
async function inTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => work(session));
  } finally {
    await session.endSession();
  }
}

export class AuthService {
  /** D-05 — cria a empresa e o usuário owner na mesma transação e inicia a sessão. */
  async register(input: RegisterInput, meta: RequestMeta): Promise<AuthResult> {
    const passwordHash = await hashPassword(input.password);
    const userId = new Types.ObjectId();

    const { tenant, user } = await inTransaction(async (session) => {
      const tenant = await tenantsService.create(
        { name: input.companyName, createdBy: userId },
        session,
      );
      // O owner nasce no tenant recém-criado: é ele que entra no contexto para o plugin de tenant.
      const context = {
        ...(getContext() ?? { requestId: 'register' }),
        tenantId: tenant._id.toString(),
      };
      const created = await runWithContext(context, () =>
        UserModel.create(
          [
            {
              _id: userId,
              email: input.email,
              name: input.name,
              passwordHash,
              role: 'owner',
              status: 'active',
              lastLoginAt: new Date(),
            },
          ],
          { session },
        ),
      );
      return { tenant, user: created[0]! };
    });

    const cookies = await this.issueSession(user, meta);
    return { session: toSessionDTO(user, tenant), cookies };
  }

  async login(input: LoginInput, meta: RequestMeta): Promise<AuthResult> {
    // Login por email é global (D-06): query de plataforma permitida pela §10.3.
    const user = await UserModel.findOne({ email: input.email })
      .select('+passwordHash +tokenVersion')
      .setOptions({ platform: true });
    if (!user) {
      await verifyPassword(await getDummyHash(), input.password);
      throw invalidCredentials();
    }
    const passwordOk = await verifyPassword(user.passwordHash, input.password);
    if (!passwordOk || user.status !== 'active') throw invalidCredentials();

    const tenant = user.tenantId ? await tenantsService.findById(user.tenantId) : null;
    if (user.tenantId && !tenant) throw invalidCredentials();
    if (tenant && tenant.status !== 'active') throw tenantSuspended();

    user.lastLoginAt = new Date();
    // Ainda no login, antes de existir contexto de tenant (§10.3).
    await UserModel.updateOne({ _id: user._id }, { lastLoginAt: user.lastLoginAt }).setOptions({
      platform: true,
    });

    const cookies = await this.issueSession(user, meta);
    return { session: toSessionDTO(user, tenant), cookies };
  }

  /**
   * §11.2 — rotação do refresh. `verifyCsrf` confere o CSRF contra a família do token antes de
   * qualquer escrita (o access token pode já ter expirado, então a sessão só é conhecida aqui).
   */
  async refresh(
    rawToken: string | undefined,
    meta: RequestMeta,
    verifyCsrf: (sessionId: string) => void,
  ): Promise<AuthResult> {
    if (!rawToken) throw new UnauthorizedError();
    const record = await RefreshTokenModel.findOne({ tokenHash: sha256(rawToken) });
    if (!record || record.expiresAt <= new Date()) throw new UnauthorizedError();
    verifyCsrf(record.familyId);

    if (record.revokedAt) {
      await this.handleReuse(record.userId, record.familyId);
      throw new UnauthorizedError();
    }

    // Refresh: a sessão é identificada pelo token, ainda sem contexto de tenant (§10.3).
    const user = await UserModel.findById(record.userId)
      .select('+tokenVersion')
      .setOptions({ platform: true });
    const tenant = user?.tenantId ? await tenantsService.findById(user.tenantId) : null;
    if (!user || user.status !== 'active' || (user.tenantId && !tenant)) {
      await this.revokeFamily(record.familyId);
      throw new UnauthorizedError();
    }
    if (tenant && tenant.status !== 'active') {
      await this.revokeFamily(record.familyId);
      throw tenantSuspended();
    }

    const nextToken = randomToken();
    const rotated = await inTransaction(async (session) => {
      // Condicional em `revokedAt: null`: duas rotações concorrentes do mesmo token → só uma vence.
      const previous = await RefreshTokenModel.findOneAndUpdate(
        { _id: record._id, revokedAt: null },
        { revokedAt: new Date(), replacedByHash: sha256(nextToken) },
        { session },
      );
      if (!previous) return false;
      await this.storeRefreshToken(user, record.familyId, nextToken, meta, session);
      return true;
    });
    if (!rotated) {
      await this.handleReuse(record.userId, record.familyId);
      throw new UnauthorizedError();
    }

    return {
      session: toSessionDTO(user, tenant),
      cookies: {
        accessToken: this.accessTokenFor(user, record.familyId),
        refreshToken: nextToken,
        csrfToken: createCsrfToken(record.familyId),
      },
    };
  }

  /** Revoga o refresh da sessão atual (a família do access token). */
  async logout(auth: AuthContext): Promise<void> {
    await RefreshTokenModel.updateMany(
      { userId: auth.userId, familyId: auth.sessionId, revokedAt: null },
      { revokedAt: new Date() },
    );
  }

  /** Revoga todos os refresh tokens do usuário e invalida todos os access tokens. */
  async logoutAll(auth: AuthContext): Promise<void> {
    await RefreshTokenModel.updateMany(
      { userId: auth.userId, revokedAt: null },
      { revokedAt: new Date() },
    );
    await UserModel.updateOne({ _id: auth.userId }, { $inc: { tokenVersion: 1 } }).setOptions(
      selfScope(auth),
    );
    await invalidateUserSession(auth.userId);
  }

  async me(auth: AuthContext): Promise<MeDTO> {
    const user = await UserModel.findOne({ _id: auth.userId }).setOptions(selfScope(auth));
    if (!user) throw new UnauthorizedError();
    const tenant = auth.tenantId ? await tenantsService.findById(auth.tenantId) : null;
    return { ...toSessionDTO(user, tenant), permissions: permissionsFor(auth) };
  }

  async updateProfile(auth: AuthContext, input: UpdateProfileInput): Promise<UserDTO> {
    const user = await UserModel.findOneAndUpdate(
      { _id: auth.userId },
      { $set: { name: input.name } },
      { new: true, runValidators: true },
    ).setOptions(selfScope(auth));
    if (!user) throw new UnauthorizedError();
    return toUserDTO(user);
  }

  /**
   * RF-07 — exige a senha atual, incrementa `tokenVersion` e revoga as outras sessões. Retorna um
   * novo access token para a sessão atual continuar válida.
   */
  async changePassword(auth: AuthContext, input: ChangePasswordInput): Promise<string> {
    const current = await UserModel.findOne({ _id: auth.userId })
      .select('+passwordHash')
      .setOptions(selfScope(auth));
    if (!current) throw new UnauthorizedError();
    if (!(await verifyPassword(current.passwordHash, input.currentPassword))) {
      throw new ValidationError([{ field: 'currentPassword', message: 'Senha atual incorreta.' }]);
    }

    const passwordHash = await hashPassword(input.newPassword);
    const user = await UserModel.findOneAndUpdate(
      { _id: auth.userId },
      { $set: { passwordHash }, $inc: { tokenVersion: 1 } },
      { new: true },
    )
      .select('+tokenVersion')
      .setOptions(selfScope(auth));
    if (!user) throw new UnauthorizedError();

    await RefreshTokenModel.updateMany(
      {
        userId: auth.userId,
        familyId: mongoose.trusted({ $ne: auth.sessionId }),
        revokedAt: null,
      },
      { revokedAt: new Date() },
    );
    await invalidateUserSession(auth.userId);
    return this.accessTokenFor(user, auth.sessionId);
  }

  /**
   * Sessão à qual um novo token CSRF fica vinculado: a do access token, senão a família de um
   * refresh token ainda válido (o cookie de refresh chega em /api/auth/*), senão anônima.
   */
  async resolveCsrfSession(
    accessSessionId: string | null,
    rawRefreshToken: string | undefined,
  ): Promise<string> {
    if (accessSessionId) return accessSessionId;
    if (rawRefreshToken) {
      const record = await RefreshTokenModel.findOne({
        tokenHash: sha256(rawRefreshToken),
        revokedAt: null,
        expiresAt: mongoose.trusted({ $gt: new Date() }),
      })
        .select('familyId')
        .lean();
      if (record) return record.familyId;
    }
    return ANONYMOUS_CSRF_SESSION;
  }

  private accessTokenFor(user: TokenSubject, familyId: string): string {
    return signAccessToken({
      sub: user._id.toString(),
      ...(user.tenantId && { tid: user.tenantId.toString() }),
      ...(user.role && { role: user.role }),
      ...(user.platformRole && { prole: user.platformRole }),
      ver: user.tokenVersion,
      sid: familyId,
    });
  }

  private async issueSession(user: TokenSubject, meta: RequestMeta): Promise<SessionCookies> {
    const familyId = randomUUID();
    const refreshToken = randomToken();
    await this.storeRefreshToken(user, familyId, refreshToken, meta);
    return {
      accessToken: this.accessTokenFor(user, familyId),
      refreshToken,
      csrfToken: createCsrfToken(familyId),
    };
  }

  private async storeRefreshToken(
    user: TokenSubject,
    familyId: string,
    refreshToken: string,
    meta: RequestMeta,
    session?: ClientSession,
  ): Promise<void> {
    await RefreshTokenModel.create(
      [
        {
          userId: user._id,
          tenantId: user.tenantId,
          tokenHash: sha256(refreshToken),
          familyId,
          expiresAt: new Date(Date.now() + refreshTokenTtlMs),
          userAgent: meta.userAgent.slice(0, 512),
          ip: meta.ip.slice(0, 64),
        },
      ],
      { session },
    );
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await RefreshTokenModel.updateMany({ familyId, revokedAt: null }, { revokedAt: new Date() });
  }

  /** §11.2 — token já revogado reapresentado: revoga a família e invalida os access tokens. */
  private async handleReuse(userId: Types.ObjectId, familyId: string): Promise<void> {
    logger.warn(
      { userId: userId.toString(), familyId },
      'reuso de refresh token detectado; família revogada',
    );
    await this.revokeFamily(familyId);
    // Fluxo de refresh, sem contexto de tenant (§10.3).
    await UserModel.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } }).setOptions({
      platform: true,
    });
    await invalidateUserSession(userId.toString());
  }
}

export const authService = new AuthService();
