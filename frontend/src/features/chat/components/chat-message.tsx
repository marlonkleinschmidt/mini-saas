import { RotateCcw, TriangleAlert } from 'lucide-react';
import { memo } from 'react';

import { Button, Markdown, toast } from '../../../components/ui';
import { errorMessage } from '../../../lib/form';
import { isAnswering, isOptimisticMessage, useRetryMessage } from '../hooks/use-chat';
import { streamedText, useStream } from '../stream-store';

import { AssistantBubble, AssistantStep, ProductCardList, UserBubble } from './chat-bubbles';

import type { ChatMessageDTO } from '@mini-saas/shared';

function AssistantBody({ message }: { message: ChatMessageDTO }) {
  const stream = useStream(message.id);
  const retry = useRetryMessage();

  if (message.status === 'failed') {
    return (
      <div className='grid justify-items-start gap-3'>
        {message.content && <Markdown content={message.content} />}
        <p className='flex items-start gap-2 text-[13.5px] leading-relaxed text-danger'>
          <TriangleAlert aria-hidden className='mt-0.5 size-4 shrink-0' />
          {message.error?.message ?? 'Não consegui responder agora. Tente novamente em instantes.'}
        </p>
        <Button
          variant='secondary'
          size='sm'
          loading={retry.isPending}
          onClick={() =>
            retry.mutate(message, {
              onError: (error) =>
                toast.error('Não foi possível tentar novamente', errorMessage(error)),
            })
          }
        >
          {!retry.isPending && <RotateCcw className='size-4' />}
          Tentar novamente
        </Button>
      </div>
    );
  }

  if (message.status === 'completed') {
    return (
      <>
        <Markdown content={message.content} />
        {message.products.length > 0 && (
          <ProductCardList products={message.products} linkProducts />
        )}
      </>
    );
  }

  // Em andamento: texto dos deltas (ou o parcial salvo, se a tela abriu no meio da resposta).
  const text = streamedText(stream) ?? message.content;
  const step = stream?.step ?? 'thinking';
  const showStep = !text || step === 'searching_products';
  return (
    <div className='grid gap-2'>
      {showStep && <AssistantStep step={step} />}
      {text && <Markdown content={text} />}
    </div>
  );
}

/** Bolha da timeline: pergunta do usuário (direita) ou resposta do assistente (esquerda). */
export const ChatMessage = memo(function ChatMessage({ message }: { message: ChatMessageDTO }) {
  if (message.role === 'user') {
    return <UserBubble dimmed={isOptimisticMessage(message)}>{message.content}</UserBubble>;
  }

  return (
    <AssistantBubble busy={isAnswering(message)}>
      <AssistantBody message={message} />
    </AssistantBubble>
  );
});
