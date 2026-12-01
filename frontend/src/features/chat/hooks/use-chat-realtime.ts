import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { getSocket } from '../../../lib/socket';
import { chatKeys } from '../api/keys';
import { appendStreamDelta, clearStream, setStreamStep } from '../stream-store';

import { applyMessageResult, updateMessageInCache } from './use-chat';

import type { ServerToClientEvents } from '@mini-saas/shared';

// O texto em streaming só some depois que o cache já mostra a mensagem final (sem piscar o parcial).
const CLEAR_STREAM_DELAY_MS = 1_000;

/**
 * §16.3 / §21.4 — handlers de socket do chat, registrados enquanto a tela de chat está aberta (os
 * eventos chegam na sala do usuário, de qualquer conversa dele). Etapa e deltas vão para o
 * `stream-store`; status, conclusão e falha atualizam a timeline no cache. Ao reconectar, tudo é
 * recarregado (eventos perdidos enquanto estava desconectado).
 */
export function useChatRealtime() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const socket = getSocket();

    const finish = (conversationId: string, messageId: string) => {
      setTimeout(() => clearStream(messageId), CLEAR_STREAM_DELAY_MS);
      // Cancela um refetch da timeline que tenha lido o banco antes da conclusão (senão ele
      // devolveria a mensagem ainda "em andamento" por cima do resultado final).
      void queryClient.invalidateQueries({ queryKey: chatKeys.messages(conversationId) });
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversation(conversationId) });
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversationLists() });
    };

    const onStatus: ServerToClientEvents['chat:message.status'] = (payload) => {
      if (payload.step) setStreamStep(payload.messageId, payload.step);
      updateMessageInCache(queryClient, payload.conversationId, payload.messageId, (message) =>
        message.status === 'completed' || message.status === 'failed'
          ? message
          : { ...message, status: payload.status },
      );
    };
    const onDelta: ServerToClientEvents['chat:message.delta'] = ({ messageId, seq, delta }) => {
      appendStreamDelta(messageId, seq, delta);
    };
    const onCompleted: ServerToClientEvents['chat:message.completed'] = (message) => {
      applyMessageResult(queryClient, message.conversationId, message.id, message);
      finish(message.conversationId, message.id);
    };
    const onFailed: ServerToClientEvents['chat:message.failed'] = (payload) => {
      applyMessageResult(queryClient, payload.conversationId, payload.messageId, {
        status: 'failed',
        error: payload.error,
      });
      finish(payload.conversationId, payload.messageId);
    };
    const onConnect = () => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.all });
    };

    socket.on('chat:message.status', onStatus);
    socket.on('chat:message.delta', onDelta);
    socket.on('chat:message.completed', onCompleted);
    socket.on('chat:message.failed', onFailed);
    socket.on('connect', onConnect);
    return () => {
      socket.off('chat:message.status', onStatus);
      socket.off('chat:message.delta', onDelta);
      socket.off('chat:message.completed', onCompleted);
      socket.off('chat:message.failed', onFailed);
      socket.off('connect', onConnect);
    };
  }, [queryClient]);
}
