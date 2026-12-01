import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';

import {
  deleteConversation,
  getConversation,
  listConversations,
  listMessages,
  renameConversation,
  retryChatMessage,
  sendChatMessage,
} from '../api/chat';
import { chatKeys } from '../api/keys';

import type {
  ChatMessageDTO,
  ChatMessagesPage,
  ChatSendInput,
  ConversationListQuery,
} from '@mini-saas/shared';

export type MessagesData = InfiniteData<ChatMessagesPage, string | undefined>;

const CONVERSATIONS_PAGE_SIZE = 20;
const OPTIMISTIC_PREFIX = 'optimistic-';

export const isOptimisticMessage = (message: ChatMessageDTO) =>
  message.id.startsWith(OPTIMISTIC_PREFIX);

export const isAnswering = (message: ChatMessageDTO) =>
  message.role === 'assistant' && (message.status === 'pending' || message.status === 'streaming');

/** Timeline em ordem cronológica (a 1ª página é a mais recente; as seguintes, mais antigas). */
export function flattenMessages(data: { pages: ChatMessagesPage[] } | undefined): ChatMessageDTO[] {
  if (!data) return [];
  return [...data.pages].reverse().flatMap((page) => page.data);
}

// Resultado final que chegou pelo socket antes do 202 do envio (falha imediata, por exemplo): é
// aplicado quando a mensagem entra no cache.
const earlyResults = new Map<string, Partial<ChatMessageDTO>>();

function withEarlyResult(message: ChatMessageDTO): ChatMessageDTO {
  const early = earlyResults.get(message.id);
  if (!early) return message;
  earlyResults.delete(message.id);
  return { ...message, ...early };
}

/**
 * Aplica o resultado final de uma resposta (evento `completed`/`failed`). Mensagem ainda fora do
 * cache fica guardada para o `onSuccess` do envio.
 */
export function applyMessageResult(
  queryClient: QueryClient,
  conversationId: string,
  messageId: string,
  patch: Partial<ChatMessageDTO>,
) {
  const found = updateMessageInCache(queryClient, conversationId, messageId, (message) => ({
    ...message,
    ...patch,
  }));
  if (!found) earlyResults.set(messageId, patch);
}

export function updateMessageInCache(
  queryClient: QueryClient,
  conversationId: string,
  messageId: string,
  update: (message: ChatMessageDTO) => ChatMessageDTO,
): boolean {
  let found = false;
  queryClient.setQueryData<MessagesData>(chatKeys.messages(conversationId), (data) => {
    if (!data) return data;
    return {
      ...data,
      pages: data.pages.map((page) => ({
        ...page,
        data: page.data.map((message) => {
          if (message.id !== messageId) return message;
          found = true;
          return update(message);
        }),
      })),
    };
  });
  return found;
}

/** Acrescenta mensagens ao fim da timeline (sem duplicar ids já presentes). */
function appendMessages(data: MessagesData, messages: ChatMessageDTO[]): MessagesData {
  const ids = new Set(messages.map((message) => message.id));
  const pages = data.pages.map((page) => ({
    ...page,
    data: page.data.filter((message) => !ids.has(message.id)),
  }));
  const [newest, ...older] = pages;
  return {
    ...data,
    pages: [{ ...newest!, data: [...newest!.data, ...messages] }, ...older],
  };
}

function removeOptimistic(data: MessagesData): MessagesData {
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      data: page.data.filter((message) => !isOptimisticMessage(message)),
    })),
  };
}

export function optimisticMessages(conversationId: string, text: string): ChatMessageDTO[] {
  const now = new Date().toISOString();
  const base = { conversationId, products: [], error: null, createdAt: now, updatedAt: now };
  return [
    {
      ...base,
      id: `${OPTIMISTIC_PREFIX}user`,
      role: 'user',
      content: text,
      status: 'completed',
    },
    {
      ...base,
      id: `${OPTIMISTIC_PREFIX}assistant`,
      role: 'assistant',
      content: '',
      status: 'pending',
    },
  ];
}

export function useConversations(query: Pick<Partial<ConversationListQuery>, 'q'>) {
  return useInfiniteQuery({
    queryKey: chatKeys.conversationList(query),
    queryFn: ({ pageParam }) =>
      listConversations({ ...query, page: pageParam, pageSize: CONVERSATIONS_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
    placeholderData: keepPreviousData,
  });
}

export function useConversation(id: string | undefined) {
  return useQuery({
    queryKey: chatKeys.conversation(id ?? ''),
    queryFn: () => getConversation(id!),
    enabled: id !== undefined,
  });
}

/**
 * §14.10 — timeline paginada por cursor (rolar para cima carrega as mais antigas). Sempre refeita ao
 * abrir a conversa: eventos de socket recebidos fora da tela de chat não chegam ao cache.
 */
export function useMessages(conversationId: string | undefined) {
  return useInfiniteQuery({
    queryKey: chatKeys.messages(conversationId ?? ''),
    queryFn: ({ pageParam }) => listMessages(conversationId!, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) =>
      last.meta.hasMore && last.meta.nextCursor ? last.meta.nextCursor : undefined,
    enabled: conversationId !== undefined,
    staleTime: 0,
  });
}

/**
 * §21.3 — envio otimista: a pergunta e a bolha "Pensando..." aparecem antes do 202. Conversa nova não
 * tem timeline em cache; a tela mostra o envio pendente até o 202 criar a conversa.
 */
export function useSendMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sendChatMessage,
    onMutate: async ({ conversationId, message }: ChatSendInput) => {
      if (!conversationId) return;
      const key = chatKeys.messages(conversationId);
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<MessagesData>(key, (data) =>
        data ? appendMessages(data, optimisticMessages(conversationId, message)) : data,
      );
    },
    onSuccess: ({ conversation, userMessage, assistantMessage }, { conversationId }) => {
      queryClient.setQueryData(chatKeys.conversation(conversation.id), conversation);
      const received = [userMessage, withEarlyResult(assistantMessage)];
      queryClient.setQueryData<MessagesData>(chatKeys.messages(conversation.id), (data) => {
        if (data) return appendMessages(removeOptimistic(data), received);
        // Conversa nova: a timeline são as duas mensagens criadas agora.
        if (conversationId) return data;
        return {
          pages: [{ data: received, meta: { hasMore: false, nextCursor: null } }],
          pageParams: [undefined],
        };
      });
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversationLists() });
    },
    onError: (_error, { conversationId }) => {
      if (!conversationId) return;
      queryClient.setQueryData<MessagesData>(chatKeys.messages(conversationId), (data) =>
        data ? removeOptimistic(data) : data,
      );
    },
  });
}

export function useRetryMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (message: Pick<ChatMessageDTO, 'id' | 'conversationId'>) =>
      retryChatMessage(message.id),
    onSuccess: (message) => {
      updateMessageInCache(queryClient, message.conversationId, message.id, (current) =>
        // O socket pode já ter trazido o resultado da nova tentativa.
        current.status === 'completed' ? current : message,
      );
    },
  });
}

export function useRenameConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => renameConversation(id, { title }),
    onSuccess: (conversation) => {
      queryClient.setQueryData(chatKeys.conversation(conversation.id), conversation);
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversationLists() });
    },
  });
}

export function useDeleteConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteConversation,
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: chatKeys.conversation(id) });
      queryClient.removeQueries({ queryKey: chatKeys.messages(id) });
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversationLists() });
    },
  });
}
