import { z } from 'zod';

import { objectIdSchema } from './common.js';
import { listQuerySchema } from './pagination.js';

// §12.8 / §12.9 — conversas e mensagens do chat com o agente de IA (sempre do próprio usuário).
export const CONVERSATION_STATUSES = ['idle', 'responding'] as const;
export type ConversationStatus = (typeof CONVERSATION_STATUSES)[number];

export const CHAT_MESSAGE_ROLES = ['user', 'assistant'] as const;
export type ChatMessageRole = (typeof CHAT_MESSAGE_ROLES)[number];

export const CHAT_MESSAGE_STATUSES = ['pending', 'streaming', 'completed', 'failed'] as const;
export type ChatMessageStatus = (typeof CHAT_MESSAGE_STATUSES)[number];

// §16.3 — etapa exibida enquanto o agente trabalha ("Consultando produtos...").
export const CHAT_STEPS = ['thinking', 'searching_products', 'writing'] as const;
export type ChatStep = (typeof CHAT_STEPS)[number];

export const CHAT_USER_MESSAGE_MAX_LENGTH = 2000;
export const CHAT_ASSISTANT_MESSAGE_MAX_LENGTH = 20_000;
export const CONVERSATION_TITLE_MAX_LENGTH = 120;
export const CHAT_MESSAGES_PAGE_MAX = 50;

// POST /api/chat — o tenant e o usuário vêm da sessão; `conversationId` ausente cria uma conversa.
export const chatSendSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(1, 'Digite uma mensagem.')
      .max(
        CHAT_USER_MESSAGE_MAX_LENGTH,
        `Use no máximo ${CHAT_USER_MESSAGE_MAX_LENGTH} caracteres.`,
      ),
    conversationId: objectIdSchema.optional(),
  })
  .strict();

// GET /api/chat/conversations?page&pageSize&q (busca no título).
export const conversationListQuerySchema = listQuerySchema
  .pick({ page: true, pageSize: true, q: true })
  .strict();

// PATCH /api/chat/conversations/:id
export const conversationUpdateSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Informe um título.')
      .max(
        CONVERSATION_TITLE_MAX_LENGTH,
        `Use no máximo ${CONVERSATION_TITLE_MAX_LENGTH} caracteres.`,
      ),
  })
  .strict();

// GET /api/chat/conversations/:id/messages?before&limit — timeline paginada por cursor (§14.10):
// `before` é o `nextCursor` da página anterior (createdAt ISO da mensagem mais antiga recebida).
export const chatMessagesQuerySchema = z
  .object({
    before: z.iso.datetime().optional(),
    limit: z.coerce.number().int().min(1).max(CHAT_MESSAGES_PAGE_MAX).default(30),
  })
  .strict();

export type ChatSendInput = z.infer<typeof chatSendSchema>;
export type ConversationListQuery = z.infer<typeof conversationListQuerySchema>;
export type ConversationUpdateInput = z.infer<typeof conversationUpdateSchema>;
export type ChatMessagesQuery = z.infer<typeof chatMessagesQuerySchema>;
