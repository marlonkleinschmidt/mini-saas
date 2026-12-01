// §14.10 — conversas e mensagens do usuário da sessão com o agente de catálogo. Envio e "tentar
// novamente" respondem 202: a resposta chega pelo socket (§16.3).
import { api } from '../../../lib/api';

import type {
  ChatMessageDTO,
  ChatMessagesPage,
  ChatSendInput,
  ChatSendResultDTO,
  ConversationDTO,
  ConversationListQuery,
  ConversationUpdateInput,
  Paginated,
} from '@mini-saas/shared';

type Data<T> = { data: T };

export async function sendChatMessage(input: ChatSendInput): Promise<ChatSendResultDTO> {
  const response = await api.post<Data<ChatSendResultDTO>>('/chat', input);
  return response.data.data;
}

export async function retryChatMessage(messageId: string): Promise<ChatMessageDTO> {
  const response = await api.post<Data<ChatMessageDTO>>(`/chat/messages/${messageId}/retry`);
  return response.data.data;
}

export async function listConversations(
  query: Partial<ConversationListQuery>,
): Promise<Paginated<ConversationDTO>> {
  const response = await api.get<Paginated<ConversationDTO>>('/chat/conversations', {
    params: query,
  });
  return response.data;
}

export async function getConversation(id: string): Promise<ConversationDTO> {
  const response = await api.get<Data<ConversationDTO>>(`/chat/conversations/${id}`);
  return response.data.data;
}

export async function renameConversation(
  id: string,
  input: ConversationUpdateInput,
): Promise<ConversationDTO> {
  const response = await api.patch<Data<ConversationDTO>>(`/chat/conversations/${id}`, input);
  return response.data.data;
}

export async function deleteConversation(id: string): Promise<void> {
  await api.delete(`/chat/conversations/${id}`);
}

/** Página da timeline: `before` é o `nextCursor` da página anterior (mensagens mais antigas). */
export async function listMessages(
  conversationId: string,
  before: string | undefined,
): Promise<ChatMessagesPage> {
  const response = await api.get<ChatMessagesPage>(
    `/chat/conversations/${conversationId}/messages`,
    { params: { before } },
  );
  return response.data;
}
