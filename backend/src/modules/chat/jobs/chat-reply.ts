// §17.4 — processador `chat.reply` (fila `ai`, somente no worker). Roda o agente com o contexto do
// tenant restaurado pelo createProcessor, publica os tokens em `chat:message.delta` (a cada 100 ms,
// com `seq`), persiste o conteúdo parcial a cada 1 s e conclui a mensagem com produtos citados,
// tools usadas e consumo de tokens. Idempotência: só processa mensagem `pending`/`streaming` cujo
// `jobId` é o deste job. Memória (§10.6): cada turno parte do checkpoint da última resposta
// concluída, então tentativas que falharam no meio não deixam lixo no histórico do modelo.
import { chatReplyJobSchema, CHAT_ASSISTANT_MESSAGE_MAX_LENGTH } from '@mini-saas/shared';
import { UnrecoverableError, type Job } from 'bullmq';
import { AIMessage, AIMessageChunk, HumanMessage, type BaseMessage } from 'langchain';
import mongoose from 'mongoose';

import { AppError } from '../../../base/errors/index.js';
import { publishEvent } from '../../../base/events/publisher.js';
import { createProcessor, isFinalAttempt } from '../../../base/jobs/create-processor.js';
import { config } from '../../../core/config.js';
import { logger } from '../../../core/logger.js';
import { createChatAgent } from '../../ai/agent.js';
import { ToolActivity } from '../../ai/tools/activity.js';
import { tenantsService } from '../../tenants/service.js';
import { getCheckpointer, threadIdFor } from '../checkpointer.js';
import { ConversationModel } from '../conversation.model.js';
import { ChatMessageModel, type ChatMessageDocument } from '../message.model.js';
import { chatService, toMessageDTO } from '../service.js';

import type { ChatReplyJobData, ChatStep } from '@mini-saas/shared';

const DELTA_INTERVAL_MS = 100;
const PERSIST_INTERVAL_MS = 1_000;
/** Teto de uma resposta (o modelo tem timeout de 60 s por chamada; o agente pode fazer várias). */
const RUN_TIMEOUT_MS = 3 * 60_000;
/** Passos do grafo (modelo ↔ tools) por resposta. */
const RECURSION_LIMIT = 25;

type Target = { userId: string };
type MessageIds = { conversationId: string; messageId: string };

/** Acumula o texto, publica deltas com throttle e persiste o parcial para recuperação. */
class ReplyWriter {
  content = '';
  private pending = '';
  private seq = 0;
  private lastDeltaAt = 0;
  private lastPersistAt = Date.now();

  constructor(
    private readonly target: Target,
    private readonly ids: MessageIds,
    private readonly persist: (content: string) => Promise<void>,
  ) {}

  async push(text: string): Promise<void> {
    const room = CHAT_ASSISTANT_MESSAGE_MAX_LENGTH - this.content.length;
    if (room <= 0) return;
    const accepted = text.slice(0, room);
    this.content += accepted;
    this.pending += accepted;
    const now = Date.now();
    if (now - this.lastDeltaAt >= DELTA_INTERVAL_MS) await this.flush();
    if (now - this.lastPersistAt >= PERSIST_INTERVAL_MS) {
      this.lastPersistAt = now;
      await this.persist(this.content);
    }
  }

  async flush(): Promise<void> {
    this.lastDeltaAt = Date.now();
    if (!this.pending) return;
    const delta = this.pending;
    this.pending = '';
    await publishEvent(this.target, 'chat:message.delta', { ...this.ids, delta, seq: this.seq++ });
  }
}

const isModelOutput = (message: BaseMessage): message is AIMessage | AIMessageChunk =>
  AIMessageChunk.isInstance(message) || AIMessage.isInstance(message);

/**
 * Erros que não adiantam repetir: 4xx da OpenAI (exceto 408/409/429), configuração ausente e erros
 * de aplicação (ex.: tenant divergente na tool). Os demais (rede, 5xx, timeout) seguem o backoff.
 */
function toUnrecoverable(err: unknown): UnrecoverableError | null {
  if (err instanceof UnrecoverableError) return err;
  const status = (err as { status?: unknown } | null)?.status;
  const clientError =
    typeof status === 'number' &&
    status >= 400 &&
    status < 500 &&
    ![408, 409, 429].includes(status);
  const missingConfig = err instanceof Error && err.message.startsWith('Configuração ausente');
  if (clientError || missingConfig || err instanceof AppError) {
    return new UnrecoverableError('Falha não retentável ao gerar a resposta do chat.');
  }
  return null;
}

/** Checkpoint da última resposta concluída da conversa (`null`: começa sem histórico). */
async function baseCheckpoint(data: ChatReplyJobData, threadId: string): Promise<string | null> {
  const last = await ChatMessageModel.findOne({
    conversationId: data.conversationId,
    role: 'assistant',
    status: 'completed',
    _id: mongoose.trusted({ $ne: data.assistantMessageId }),
  })
    .sort({ createdAt: -1 })
    .select('checkpointId');
  if (last) return last.checkpointId;
  // Nenhuma resposta concluída: o que houver na thread é resto de tentativa que falhou.
  await getCheckpointer().deleteThread(threadId);
  return null;
}

async function generateReply(
  data: ChatReplyJobData,
  job: Job,
  signal: AbortSignal | undefined,
): Promise<void> {
  const jobId = job.id!;
  const target: Target = { userId: data.userId };
  const ids: MessageIds = {
    conversationId: data.conversationId,
    messageId: data.assistantMessageId,
  };
  const guard = { _id: data.assistantMessageId, jobId };

  const [question, tenant] = await Promise.all([
    ChatMessageModel.findOne({
      _id: data.userMessageId,
      conversationId: data.conversationId,
      userId: data.userId,
      role: 'user',
    }),
    tenantsService.findById(data.tenantId),
  ]);
  if (!question) throw new UnrecoverableError('Pergunta do chat não encontrada.');

  // Cada tentativa recomeça do zero (o `seq` dos deltas também).
  await ChatMessageModel.updateOne(guard, {
    $set: { status: 'streaming', content: '', error: null, productRefs: [], toolCalls: [] },
  });
  let step: ChatStep = 'thinking';
  await publishEvent(target, 'chat:message.status', { ...ids, status: 'streaming', step });
  const setStep = (next: ChatStep): void => {
    if (step === next) return;
    step = next;
    void publishEvent(target, 'chat:message.status', { ...ids, status: 'streaming', step });
  };

  const threadId = threadIdFor(data.conversationId);
  const checkpointId = await baseCheckpoint(data, threadId);
  const activity = new ToolActivity(() => setStep('searching_products'));
  const agent = createChatAgent({ tenantName: tenant?.name ?? 'sua empresa', activity });
  const writer = new ReplyWriter(target, ids, async (content) => {
    await ChatMessageModel.updateOne({ ...guard, status: 'streaming' }, { $set: { content } });
  });
  const usage = { inputTokens: 0, outputTokens: 0 };

  const stream = await agent.stream(
    { messages: [new HumanMessage({ id: question._id.toString(), content: question.content })] },
    {
      configurable: { thread_id: threadId, ...(checkpointId && { checkpoint_id: checkpointId }) },
      context: { tenantId: data.tenantId, userId: data.userId },
      streamMode: 'messages',
      recursionLimit: RECURSION_LIMIT,
      signal: AbortSignal.any([AbortSignal.timeout(RUN_TIMEOUT_MS), ...(signal ? [signal] : [])]),
    },
  );
  for await (const [message] of stream) {
    if (!isModelOutput(message)) continue;
    usage.inputTokens += message.usage_metadata?.input_tokens ?? 0;
    usage.outputTokens += message.usage_metadata?.output_tokens ?? 0;
    const text = message.text;
    if (!text) continue;
    setStep('writing');
    await writer.push(text);
  }
  await writer.flush();

  const content = writer.content.trim();
  if (!content) throw new UnrecoverableError('O modelo não gerou texto.');
  const latest = await getCheckpointer().getTuple({ configurable: { thread_id: threadId } });
  const completed = await ChatMessageModel.findOneAndUpdate(
    { ...guard, status: 'streaming' },
    {
      $set: {
        status: 'completed',
        content,
        productRefs: activity.productRefs,
        toolCalls: activity.toolCalls,
        usage: { ...usage, model: config.OPENAI_MODEL },
        checkpointId: latest?.config.configurable?.checkpoint_id ?? null,
        error: null,
      },
    },
    { new: true },
  );
  if (!completed) {
    logger.warn({ jobId }, 'resposta do chat concluída após ser encerrada; descartada');
    return;
  }
  await ConversationModel.updateOne(
    { _id: data.conversationId },
    { $set: { status: 'idle', lastMessageAt: new Date() }, $inc: { messageCount: 2 } },
  );
  await publishEvent(target, 'chat:message.completed', await toMessageDTO(completed));
  // Sem conteúdo das mensagens no log (§17, privacidade).
  logger.info(
    {
      jobId,
      toolCalls: activity.toolCalls.length,
      products: activity.productRefs.length,
      ...usage,
    },
    'resposta do chat concluída',
  );
}

export const chatReplyProcessor = createProcessor(
  chatReplyJobSchema,
  async (data, job, { signal }) => {
    const message: ChatMessageDocument | null = await ChatMessageModel.findOne({
      _id: data.assistantMessageId,
      conversationId: data.conversationId,
      userId: data.userId,
      role: 'assistant',
    });
    // Mensagem apagada, já terminada ou refeita por outro job ("tentar novamente"): nada a fazer.
    if (
      !message ||
      message.jobId !== job.id ||
      !['pending', 'streaming'].includes(message.status)
    ) {
      logger.info({ jobId: job.id }, 'resposta do chat já tratada; job ignorado');
      return;
    }
    try {
      await generateReply(data, job, signal);
    } catch (err) {
      const unrecoverable = toUnrecoverable(err);
      if (unrecoverable && unrecoverable !== err) {
        logger.error({ err, jobId: job.id }, 'falha não retentável na resposta do chat');
      }
      const failure = unrecoverable ?? err;
      if (isFinalAttempt(job, failure)) await chatService.failReply(message);
      throw failure;
    }
  },
  { scope: 'tenant' },
);
