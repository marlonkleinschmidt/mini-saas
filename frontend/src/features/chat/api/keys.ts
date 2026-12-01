import type { ConversationListQuery } from '@mini-saas/shared';

// Query keys do chat (§21.4).
export const chatKeys = {
  all: ['chat'] as const,
  conversationLists: () => [...chatKeys.all, 'conversations'] as const,
  conversationList: (query: Partial<ConversationListQuery>) =>
    [...chatKeys.conversationLists(), query] as const,
  conversation: (id: string) => [...chatKeys.all, 'conversation', id] as const,
  messages: (conversationId: string) => [...chatKeys.all, 'messages', conversationId] as const,
};
