// §14.10 / D-04 — chat com o agente de IA. A api só persiste e enfileira: `POST /api/chat` grava a
// mensagem do usuário e a do assistente (`pending`), marca a conversa como `responding`, enfileira
// `chat.reply` na fila `ai` e responde 202; a resposta chega pelo socket (worker). Regra de
// instância: conversas e mensagens são só do próprio usuário (`userId` da sessão em todo filtro);
// id de outro usuário/tenant → 404. Conversa `responding` não aceita novo envio (409).
import { JOB_NAMES, type ChatReplyJobData } from '@mini-saas/shared';
import mongoose, { Types } from 'mongoose';

import { getContext } from '../../base/context/tenant-context.js';
import {
  AppError,
  ConflictError,
  NotFoundError,
  TenantContextError,
} from '../../base/errors/index.js';
import { publishEvent } from '../../base/events/publisher.js';
import { paginate } from '../../base/pagination/index.js';
import { escapeRegex } from '../../base/utils/regex.js';
import { logger } from '../../core/logger.js';
import { getQueue } from '../../core/queues.js';
import { productsService } from '../products/service.js';

import { getCheckpointer, threadIdFor } from './checkpointer.js';
import { ConversationModel, type ConversationDocument } from './conversation.model.js';
import { ChatMessageModel, type ChatMessageDocument, type MessageError } from './message.model.js';

import type { AuthContext } from '../../core/middlewares/authenticate.js';
import type {
  ChatMessageDTO,
  ChatMessagesPage,
  ChatMessagesQuery,
  ChatSendInput,
  ChatSendResultDTO,
  ConversationDTO,
  ConversationListQuery,
  ConversationUpdateInput,
  Paginated,
} from '@mini-saas/shared';

const TITLE_LENGTH = 60;

const BUSY_MESSAGE = 'Aguarde a resposta anterior terminar.';

/** §17.4 — erro amigável de resposta que falhou (o detalhe técnico fica só no log). */
export const REPLY_FAILED: MessageError = {
  code: 'AI_REPLY_FAILED',
  message: 'Não consegui responder agora. Tente novamente em instantes.',
};

const ENQUEUE_FAILED: MessageError = {
  code: 'SERVICE_UNAVAILABLE',
  message: 'Não foi possível enviar sua mensagem agora. Tente novamente em instantes.',
};

/** §17.4 item 6 — título = primeiros 60 caracteres da primeira pergunta (sem chamar o LLM). */
const titleFrom = (message: string): string =>
  message.replace(/\s+/g, ' ').trim().slice(0, TITLE_LENGTH).trim();

/**
 * `jobId` do `chat.reply` (o BullMQ não aceita ":" em ids customizados): `chat-{messageId}` no envio
 * e um sufixo novo a cada "Tentar novamente" (o job anterior pode continuar retido como falho).
 */
const replyJobId = (messageId: Types.ObjectId, retry = false): string =>
  `chat-${messageId.toString()}${retry ? `-${Date.now().toString(36)}` : ''}`;

export function toConversationDTO(conversation: ConversationDocument): ConversationDTO {
  return {
    id: conversation._id.toString(),
    title: conversation.title,
    lastMessageAt: conversation.lastMessageAt.toISOString(),
    messageCount: conversation.messageCount,
    status: conversation.status,
    createdAt: conversation.createdAt.toISOString(),
  };
}

/** DTOs com os cards dos produtos citados resolvidos em uma única consulta (tenant do contexto). */
export async function toMessageDTOs(messages: ChatMessageDocument[]): Promise<ChatMessageDTO[]> {
  const refs = messages.flatMap((message) => message.productRefs.map((id) => id.toString()));
  const products = await productsService.summaries(refs);
  return messages.map((message) => ({
    id: message._id.toString(),
    conversationId: message.conversationId.toString(),
    role: message.role,
    content: message.content,
    status: message.status,
    products: message.productRefs.flatMap((id) => products.get(id.toString()) ?? []),
    error: message.error ? { code: message.error.code, message: message.error.message } : null,
    createdAt: message.createdAt.toISOString(),
    updatedAt: message.updatedAt.toISOString(),
  }));
}

export async function toMessageDTO(message: ChatMessageDocument): Promise<ChatMessageDTO> {
  const [dto] = await toMessageDTOs([message]);
  return dto!;
}

const releaseConversation = (conversationId: Types.ObjectId | string) =>
  ConversationModel.updateOne({ _id: conversationId }, { $set: { status: 'idle' } });

class ChatService {
  async send(auth: AuthContext, input: ChatSendInput): Promise<ChatSendResultDTO> {
    const now = new Date();
    const conversation = input.conversationId
      ? await this.claimConversation(auth, input.conversationId, now)
      : await ConversationModel.create({
          userId: auth.userId,
          title: titleFrom(input.message),
          lastMessageAt: now,
          status: 'responding',
        });

    const assistantId = new Types.ObjectId();
    let messages: ChatMessageDocument[];
    try {
      // createdAt distintos: a paginação por cursor (createdAt) não separa nem pula o par.
      messages = await ChatMessageModel.create(
        [
          {
            conversationId: conversation._id,
            userId: auth.userId,
            role: 'user',
            content: input.message,
            status: 'completed',
            createdAt: now,
          },
          {
            _id: assistantId,
            conversationId: conversation._id,
            userId: auth.userId,
            role: 'assistant',
            status: 'pending',
            jobId: replyJobId(assistantId),
            createdAt: new Date(now.getTime() + 1),
          },
        ],
        { ordered: true },
      );
    } catch (err) {
      await releaseConversation(conversation._id);
      throw err;
    }
    const [userMessage, assistantMessage] = messages as [ChatMessageDocument, ChatMessageDocument];

    await this.enqueueReply(auth, userMessage, assistantMessage);
    const [userDTO, assistantDTO] = (await toMessageDTOs([userMessage, assistantMessage])) as [
      ChatMessageDTO,
      ChatMessageDTO,
    ];
    return {
      conversation: toConversationDTO(conversation),
      userMessage: userDTO,
      assistantMessage: assistantDTO,
    };
  }

  /** "Tentar novamente" (apenas resposta `failed`): refaz a mesma mensagem do assistente. */
  async retry(auth: AuthContext, messageId: string): Promise<ChatMessageDTO> {
    const failed = await ChatMessageModel.findOne({
      _id: messageId,
      userId: auth.userId,
      role: 'assistant',
    });
    if (!failed) throw new NotFoundError();
    if (failed.status !== 'failed') {
      throw new ConflictError('Só é possível tentar novamente uma resposta que falhou.');
    }
    const question = await ChatMessageModel.findOne({
      conversationId: failed.conversationId,
      userId: auth.userId,
      role: 'user',
      createdAt: mongoose.trusted({ $lt: failed.createdAt }),
    }).sort({ createdAt: -1 });
    if (!question) throw new NotFoundError();

    const conversationId = failed.conversationId.toString();
    await this.claimConversation(auth, conversationId, new Date());
    const assistantMessage = await ChatMessageModel.findOneAndUpdate(
      { _id: failed._id, status: 'failed' },
      {
        $set: {
          status: 'pending',
          content: '',
          error: null,
          productRefs: [],
          toolCalls: [],
          usage: null,
          jobId: replyJobId(failed._id, true),
        },
      },
      { new: true },
    );
    if (!assistantMessage) {
      // Outra requisição refez a resposta primeiro.
      await releaseConversation(conversationId);
      throw new ConflictError(BUSY_MESSAGE);
    }
    await this.enqueueReply(auth, question, assistantMessage);
    return toMessageDTO(assistantMessage);
  }

  async listConversations(
    auth: AuthContext,
    query: ConversationListQuery,
  ): Promise<Paginated<ConversationDTO>> {
    const page = await paginate(
      ConversationModel,
      {
        userId: auth.userId,
        ...(query.q && {
          title: mongoose.trusted({ $regex: escapeRegex(query.q), $options: 'i' }),
        }),
      },
      { page: query.page, pageSize: query.pageSize, sort: { lastMessageAt: -1, _id: -1 } },
    );
    return { data: page.data.map(toConversationDTO), meta: page.meta };
  }

  async getConversation(auth: AuthContext, id: string): Promise<ConversationDTO> {
    return toConversationDTO(await this.findConversation(auth, id));
  }

  async renameConversation(
    auth: AuthContext,
    id: string,
    input: ConversationUpdateInput,
  ): Promise<ConversationDTO> {
    const conversation = await ConversationModel.findOneAndUpdate(
      { _id: id, userId: auth.userId },
      { $set: { title: input.title } },
      { new: true, runValidators: true },
    );
    if (!conversation) throw new NotFoundError();
    return toConversationDTO(conversation);
  }

  /** Apaga conversa, mensagens e a thread do LangGraph (§12.12). Bloqueado durante uma resposta. */
  async deleteConversation(auth: AuthContext, id: string): Promise<void> {
    const deleted = await ConversationModel.findOneAndDelete({
      _id: id,
      userId: auth.userId,
      status: 'idle',
    });
    if (!deleted) {
      await this.findConversation(auth, id);
      throw new ConflictError('Aguarde a resposta terminar para excluir a conversa.');
    }
    await ChatMessageModel.deleteMany({ conversationId: deleted._id, userId: auth.userId });
    await getCheckpointer().deleteThread(threadIdFor(id));
  }

  /** Timeline por cursor (§14.10): página das mais recentes, devolvida em ordem cronológica. */
  async listMessages(
    auth: AuthContext,
    conversationId: string,
    query: ChatMessagesQuery,
  ): Promise<ChatMessagesPage> {
    await this.findConversation(auth, conversationId);
    const rows = await ChatMessageModel.find({
      conversationId,
      userId: auth.userId,
      ...(query.before && { createdAt: mongoose.trusted({ $lt: new Date(query.before) }) }),
    })
      .sort({ createdAt: -1 })
      .limit(query.limit + 1);
    const hasMore = rows.length > query.limit;
    const page = rows.slice(0, query.limit).reverse();
    return {
      data: await toMessageDTOs(page),
      meta: {
        hasMore,
        nextCursor: hasMore && page[0] ? page[0].createdAt.toISOString() : null,
      },
    };
  }

  // ----- worker (contexto do tenant restaurado pelo createProcessor) -----

  /**
   * Falha definitiva de uma resposta (processador na última tentativa ou recuperação de presas):
   * só altera a mensagem se ela ainda for deste job e não tiver terminado. Devolve `false` se não
   * havia nada a fazer.
   */
  async failReply(message: ChatMessageDocument, error: MessageError = REPLY_FAILED) {
    const failed = await ChatMessageModel.findOneAndUpdate(
      {
        _id: message._id,
        jobId: message.jobId,
        status: mongoose.trusted({ $in: ['pending', 'streaming'] }),
      },
      { $set: { status: 'failed', error } },
      { new: true },
    );
    if (!failed) return false;
    await releaseConversation(failed.conversationId);
    await publishEvent({ userId: failed.userId.toString() }, 'chat:message.failed', {
      conversationId: failed.conversationId.toString(),
      messageId: failed._id.toString(),
      error: { code: error.code, message: error.message },
    });
    return true;
  }

  // ----- auxiliares -----

  private async findConversation(auth: AuthContext, id: string): Promise<ConversationDocument> {
    const conversation = await ConversationModel.findOne({ _id: id, userId: auth.userId });
    if (!conversation) throw new NotFoundError();
    return conversation;
  }

  /** `idle` → `responding` de forma atômica: dois envios simultâneos não disparam duas respostas. */
  private async claimConversation(
    auth: AuthContext,
    id: string,
    now: Date,
  ): Promise<ConversationDocument> {
    const claimed = await ConversationModel.findOneAndUpdate(
      { _id: id, userId: auth.userId, status: 'idle' },
      { $set: { status: 'responding', lastMessageAt: now } },
      { new: true },
    );
    if (claimed) return claimed;
    await this.findConversation(auth, id);
    throw new ConflictError(BUSY_MESSAGE);
  }

  private async enqueueReply(
    auth: AuthContext,
    question: ChatMessageDocument,
    assistantMessage: ChatMessageDocument,
  ): Promise<void> {
    const ctx = getContext();
    if (!auth.tenantId || !ctx) throw new TenantContextError('chat sem tenant');
    const jobId = assistantMessage.jobId!;
    const data: ChatReplyJobData = {
      tenantId: auth.tenantId,
      userId: auth.userId,
      requestId: ctx.requestId,
      idempotencyKey: jobId,
      conversationId: assistantMessage.conversationId.toString(),
      userMessageId: question._id.toString(),
      assistantMessageId: assistantMessage._id.toString(),
    };
    try {
      await getQueue('ai').add(JOB_NAMES.chatReply, data, { jobId });
    } catch (err) {
      logger.error({ err, jobId }, 'falha ao enfileirar resposta do chat');
      await ChatMessageModel.updateOne(
        { _id: assistantMessage._id },
        { $set: { status: 'failed', error: ENQUEUE_FAILED } },
      );
      await releaseConversation(assistantMessage.conversationId);
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Serviço temporariamente indisponível.');
    }
  }
}

export const chatService = new ChatService();
export type { ChatService };
