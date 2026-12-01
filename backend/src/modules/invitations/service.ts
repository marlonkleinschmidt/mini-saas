// §14.7 / §11.4 — convites: criação, reenvio (novo token e nova expiração), revogação, prévia
// pública e aceite. Rotas autenticadas rodam no contexto do tenant (plugin ativo). A prévia e o
// aceite são públicos e identificados só pelo token de uso único: como o reset de senha, buscam o
// convite como query de plataforma (§10.3) e, a partir dele, entram no contexto do tenant do convite.
import mongoose, { type FilterQuery, type Types } from 'mongoose';

import { getContext, runWithContext } from '../../base/context/tenant-context.js';
import { randomToken, sha256 } from '../../base/crypto/index.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '../../base/errors/index.js';
import { inTransaction } from '../../base/mongoose/transaction.js';
import { buildSort } from '../../base/pagination/index.js';
import { logger } from '../../core/logger.js';
import { appLink, emailService } from '../emails/service.js';
import { TenantModel, type TenantDocument } from '../tenants/model.js';
import { UserModel, type UserDocument } from '../users/model.js';

import { InvitationModel, type Invitation, type InvitationDocument } from './model.js';

import type { AuthContext } from '../../core/middlewares/authenticate.js';
import type {
  AcceptInvitationInput,
  CreateInvitationInput,
  InvitableRole,
  InvitationDTO,
  InvitationListQuery,
  InvitationPreviewDTO,
  InvitationStatus,
  Paginated,
} from '@mini-saas/shared';

const INVITATION_TTL_MS = 7 * 24 * 3600 * 1000;

type InviterRef = { _id: Types.ObjectId; name: string } | null;
type InvitationFields = Pick<
  Invitation,
  'email' | 'role' | 'status' | 'expiresAt' | 'createdAt'
> & {
  _id: Types.ObjectId;
};

/** Pendente com prazo vencido é exibido como expirado (o job de limpeza grava o status depois). */
const effectiveStatus = (invitation: Pick<Invitation, 'status' | 'expiresAt'>): InvitationStatus =>
  invitation.status === 'pending' && invitation.expiresAt <= new Date()
    ? 'expired'
    : invitation.status;

export function toInvitationDTO(invitation: InvitationFields, inviter: InviterRef): InvitationDTO {
  return {
    id: invitation._id.toString(),
    email: invitation.email,
    role: invitation.role,
    status: effectiveStatus(invitation),
    expiresAt: invitation.expiresAt.toISOString(),
    invitedBy: inviter && { id: inviter._id.toString(), name: inviter.name },
    createdAt: invitation.createdAt.toISOString(),
  };
}

const invalidInvitation = () =>
  new AppError(404, 'NOT_FOUND', 'Este convite é inválido ou expirou.');

const emailInUse = () =>
  new ConflictError('Este email já possui uma conta.', [
    { field: 'email', message: 'Este email já possui uma conta.' },
  ]);

const pendingExists = () =>
  new ConflictError('Já existe um convite pendente para este email.', [
    { field: 'email', message: 'Já existe um convite pendente para este email.' },
  ]);

const isDuplicateKey = (err: unknown): boolean => (err as { code?: unknown })?.code === 11000;

/** §13 — admin só convida e gerencia convites de `member`. */
function assertCanManage(auth: AuthContext, role: InvitableRole): void {
  if (auth.role === 'admin' && role !== 'member') {
    throw new ForbiddenError('Administradores só podem convidar e gerenciar membros.');
  }
}

/** D-06 — email é único em toda a plataforma: a checagem é global (query de plataforma). */
async function assertEmailAvailable(email: string): Promise<void> {
  const existing = await UserModel.exists({ email }).setOptions({ platform: true });
  if (existing) throw emailInUse();
}

function statusFilter(status: InvitationStatus | undefined): FilterQuery<Invitation> {
  const now = new Date();
  switch (status) {
    case 'pending':
      return { status: 'pending', expiresAt: mongoose.trusted({ $gt: now }) };
    case 'expired':
      return {
        $or: [
          { status: 'expired' },
          { status: 'pending', expiresAt: mongoose.trusted({ $lte: now }) },
        ],
      };
    case undefined:
      return {};
    default:
      return { status };
  }
}

export interface AcceptedInvitation {
  user: UserDocument;
  tenant: TenantDocument;
  invitation: InvitationDocument;
}

export class InvitationsService {
  async list(query: InvitationListQuery): Promise<Paginated<InvitationDTO>> {
    const filter = statusFilter(query.status);
    const [docs, total] = await Promise.all([
      InvitationModel.find(filter)
        .sort(buildSort(undefined, ['createdAt'], '-createdAt'))
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .populate<{ invitedBy: InviterRef }>('invitedBy', 'name'),
      InvitationModel.countDocuments(filter),
    ]);
    return {
      data: docs.map((doc) => toInvitationDTO(doc, doc.invitedBy)),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }

  async create(auth: AuthContext, input: CreateInvitationInput): Promise<InvitationDTO> {
    assertCanManage(auth, input.role);
    await assertEmailAvailable(input.email);

    // Pendentes vencidos deste email deixam de ocupar o índice único parcial.
    await InvitationModel.updateMany(
      { email: input.email, status: 'pending', expiresAt: mongoose.trusted({ $lte: new Date() }) },
      { status: 'expired' },
    );

    const token = randomToken();
    let invitation: InvitationDocument;
    try {
      invitation = await InvitationModel.create({
        email: input.email,
        role: input.role,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
        invitedBy: auth.userId,
      });
    } catch (err) {
      if (isDuplicateKey(err)) throw pendingExists();
      throw err;
    }

    const inviter = await this.sendInvitationEmail(invitation, token);
    return toInvitationDTO(invitation, inviter);
  }

  /** Novo token e nova expiração; o link anterior deixa de valer. */
  async resend(auth: AuthContext, id: string): Promise<InvitationDTO> {
    const invitation = await InvitationModel.findOne({ _id: id });
    if (!invitation) throw new NotFoundError('Convite');
    assertCanManage(auth, invitation.role);
    if (invitation.status === 'accepted' || invitation.status === 'revoked') {
      throw new ConflictError('Este convite não pode mais ser reenviado.');
    }
    await assertEmailAvailable(invitation.email);

    const token = randomToken();
    invitation.tokenHash = sha256(token);
    invitation.expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
    invitation.status = 'pending';
    try {
      await invitation.save();
    } catch (err) {
      if (isDuplicateKey(err)) throw pendingExists();
      throw err;
    }

    const inviter = await this.sendInvitationEmail(invitation, token);
    return toInvitationDTO(invitation, inviter);
  }

  async revoke(auth: AuthContext, id: string): Promise<void> {
    const invitation = await InvitationModel.findOne({ _id: id });
    if (!invitation) throw new NotFoundError('Convite');
    assertCanManage(auth, invitation.role);
    if (invitation.status === 'accepted') throw new ConflictError('Este convite já foi aceito.');
    if (invitation.status === 'revoked') return;
    invitation.status = 'revoked';
    await invitation.save();
  }

  /** Prévia pública (🌐): só convites pendentes, no prazo e de empresa ativa. */
  async preview(token: string): Promise<InvitationPreviewDTO> {
    // Rota pública identificada pelo token de uso único (sem sessão): query de plataforma (§10.3).
    const invitation = await InvitationModel.findOne({
      tokenHash: sha256(token),
      status: 'pending',
      expiresAt: mongoose.trusted({ $gt: new Date() }),
    }).setOptions({ platform: true });
    if (!invitation) throw invalidInvitation();
    const tenant = await TenantModel.findById(invitation.tenantId);
    if (tenant?.status !== 'active') throw invalidInvitation();
    return {
      email: invitation.email,
      role: invitation.role,
      tenantName: tenant.name,
      expiresAt: invitation.expiresAt.toISOString(),
    };
  }

  /**
   * Aceite (🌐): consome o token de forma atômica e cria o usuário no tenant do convite, na mesma
   * transação (qualquer falha devolve o convite a `pending`). A sessão é emitida pelo AuthService.
   */
  async accept(
    input: Pick<AcceptInvitationInput, 'token' | 'name'>,
    passwordHash: string,
  ): Promise<AcceptedInvitation> {
    try {
      return await inTransaction(async (session) => {
        const now = new Date();
        // Fluxo público identificado pelo token de uso único: query de plataforma (§10.3).
        const invitation = await InvitationModel.findOneAndUpdate(
          {
            tokenHash: sha256(input.token),
            status: 'pending',
            expiresAt: mongoose.trusted({ $gt: now }),
          },
          { status: 'accepted', acceptedAt: now },
          { new: true, session },
        ).setOptions({ platform: true });
        if (!invitation) throw invalidInvitation();

        const tenant = await TenantModel.findById(invitation.tenantId).session(session);
        if (tenant?.status !== 'active') throw invalidInvitation();

        // A partir daqui, operações no tenant do convite (plugin de tenant ativo).
        const context = {
          ...(getContext() ?? { requestId: 'invitation-accept' }),
          tenantId: tenant._id.toString(),
        };
        return runWithContext(context, async () => {
          const [user] = await UserModel.create(
            [
              {
                email: invitation.email,
                name: input.name,
                passwordHash,
                role: invitation.role,
                status: 'active',
                lastLoginAt: now,
              },
            ],
            { session },
          );
          invitation.acceptedUserId = user!._id;
          await invitation.save({ session });
          return { user: user!, tenant, invitation };
        });
      });
    } catch (err) {
      // Email registrado depois do convite (índice único global de users).
      if (isDuplicateKey(err)) throw emailInUse();
      throw err;
    }
  }

  /** Avisa quem convidou (template `invitation-accepted`), no contexto do tenant do convite. */
  async notifyAccepted({ user, tenant, invitation }: AcceptedInvitation): Promise<void> {
    const context = {
      ...(getContext() ?? { requestId: 'invitation-accept' }),
      tenantId: tenant._id.toString(),
      userId: user._id.toString(),
    };
    await runWithContext(context, async () => {
      const inviter = await UserModel.findOne({ _id: invitation.invitedBy, status: 'active' });
      if (!inviter) return;
      await emailService.enqueue(
        'invitation-accepted',
        inviter.email,
        {
          inviterName: inviter.name,
          memberName: user.name,
          memberEmail: user.email,
          companyName: tenant.name,
          teamUrl: appLink('/equipe'),
        },
        `invitation-accepted-${invitation._id.toString()}`,
      );
    });
  }

  /** Enfileira o email do convite com o token em claro (só existe aqui e no link). */
  private async sendInvitationEmail(
    invitation: InvitationDocument,
    token: string,
  ): Promise<InviterRef> {
    const [inviter, tenant] = await Promise.all([
      UserModel.findOne({ _id: invitation.invitedBy }).select('name'),
      TenantModel.findById(invitation.tenantId).select('name'),
    ]);
    if (!inviter || !tenant) {
      logger.error({ invitationId: invitation.id }, 'convite sem remetente ou empresa');
      return null;
    }
    await emailService.enqueue(
      'invitation',
      invitation.email,
      {
        inviterName: inviter.name,
        companyName: tenant.name,
        role: invitation.role,
        acceptUrl: appLink('/convite', { token }),
        expiresAt: invitation.expiresAt.toISOString(),
      },
      // Um envio por token: reenvio gera outro token e, portanto, outro email.
      `invitation-${invitation._id.toString()}-${invitation.tokenHash.slice(0, 16)}`,
    );
    return { _id: inviter._id, name: inviter.name };
  }
}

export const invitationsService = new InvitationsService();
