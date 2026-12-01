// §17.1 — agente do chat: `createAgent` (langchain v1, sobre o LangGraph) com as tools de catálogo,
// memória no MongoDBSaver e `contextSchema` com o tenant/usuário do job (lido pelas tools para a
// checagem de defesa em profundidade). Criado por resposta: as tools registram a atividade daquela
// resposta e o prompt leva o nome da empresa e a hora atual. Somente no worker.
import { objectIdSchema } from '@mini-saas/shared';
import { createAgent, createMiddleware, HumanMessage, type BaseMessage } from 'langchain';
import { z } from 'zod';

import { config } from '../../core/config.js';
import { getCheckpointer } from '../chat/checkpointer.js';

import { createChatModel } from './llm.js';
import { buildChatSystemPrompt } from './prompts/chat-system.js';
import { createCatalogTools } from './tools/index.js';

import type { ToolActivity } from './tools/activity.js';

const agentContextSchema = z.object({ tenantId: objectIdSchema, userId: objectIdSchema });

/**
 * Janela de histórico enviada ao modelo (AI_MAX_HISTORY_MESSAGES): as últimas N mensagens, começando
 * sempre em uma pergunta do usuário (nunca separa uma chamada de tool do seu resultado). Se o turno
 * atual sozinho passar de N, ele vai inteiro. O checkpoint continua com o histórico completo.
 */
export function historyWindow(messages: BaseMessage[], max: number): BaseMessage[] {
  if (messages.length <= max) return messages;
  const isHuman = (message: BaseMessage) => HumanMessage.isInstance(message);
  const windowStart = messages.length - max;
  const firstHuman = messages.findIndex(
    (message, index) => index >= windowStart && isHuman(message),
  );
  if (firstHuman !== -1) return messages.slice(firstHuman);
  const lastHuman = messages.findLastIndex(isHuman);
  return lastHuman === -1 ? messages : messages.slice(lastHuman);
}

const historyWindowMiddleware = createMiddleware({
  name: 'HistoryWindow',
  wrapModelCall: (request, handler) =>
    handler({
      ...request,
      messages: historyWindow(request.messages, config.AI_MAX_HISTORY_MESSAGES),
    }),
});

export function createChatAgent(options: { tenantName: string; activity: ToolActivity }) {
  return createAgent({
    model: createChatModel('chat'),
    tools: createCatalogTools(options.activity),
    systemPrompt: buildChatSystemPrompt(options.tenantName),
    checkpointer: getCheckpointer(),
    contextSchema: agentContextSchema,
    middleware: [historyWindowMiddleware],
  });
}
