import type { ProductImageDTO } from './catalog.js';
import type {
  ChatMessageRole,
  ChatMessageStatus,
  ChatStep,
  ConversationStatus,
} from '../schemas/chat.js';

// §14.10 — conversa do usuário com o agente.
export interface ConversationDTO {
  id: string;
  title: string;
  lastMessageAt: string;
  messageCount: number;
  status: ConversationStatus;
  createdAt: string;
}

// Produto citado na resposta (resolvido de `productRefs`; produtos excluídos não aparecem).
export interface ProductSummaryDTO {
  id: string;
  name: string;
  priceCents: number;
  category: string;
  image: ProductImageDTO | null;
}

export interface ChatErrorDTO {
  code: string;
  message: string;
}

export interface ChatMessageDTO {
  id: string;
  conversationId: string;
  role: ChatMessageRole;
  content: string;
  status: ChatMessageStatus;
  products: ProductSummaryDTO[];
  error: ChatErrorDTO | null;
  createdAt: string;
  updatedAt: string;
}

// POST /api/chat → 202
export interface ChatSendResultDTO {
  conversation: ConversationDTO;
  userMessage: ChatMessageDTO;
  assistantMessage: ChatMessageDTO;
}

// GET /api/chat/conversations/:id/messages — mensagens em ordem cronológica (mais antiga primeiro).
export interface ChatMessagesPage {
  data: ChatMessageDTO[];
  meta: { hasMore: boolean; nextCursor: string | null };
}

// §16.3 — payloads dos eventos de chat (sala `user:{id}`).
export interface ChatMessageStatusPayload {
  conversationId: string;
  messageId: string;
  status: ChatMessageStatus;
  step?: ChatStep;
}

/** `seq` ordena os deltas de uma tentativa; recomeça em 0 quando a resposta é refeita. */
export interface ChatMessageDeltaPayload {
  conversationId: string;
  messageId: string;
  delta: string;
  seq: number;
}

export interface ChatMessageFailedPayload {
  conversationId: string;
  messageId: string;
  error: ChatErrorDTO;
}
