import { RotateCcw, Sparkles, TriangleAlert } from 'lucide-react';
import { memo } from 'react';
import { Link } from 'react-router';

import { Badge, Button, Spinner, toast } from '../../../components/ui';
import { cn } from '../../../lib/cn';
import { errorMessage } from '../../../lib/form';
import { formatBRL } from '../../../lib/format';
import { ProductImage } from '../../products/components/product-image';
import { isAnswering, isOptimisticMessage, useRetryMessage } from '../hooks/use-chat';
import { streamedText, useStream } from '../stream-store';

import { Markdown } from './markdown';

import type { ChatMessageDTO, ChatStep, ProductSummaryDTO } from '@mini-saas/shared';

const STEP_LABELS: Record<ChatStep, string> = {
  thinking: 'Pensando...',
  searching_products: 'Consultando produtos...',
  writing: 'Escrevendo...',
};

function ProductCards({ products }: { products: ProductSummaryDTO[] }) {
  return (
    <ul aria-label='Produtos citados' className='mt-3 grid gap-2 sm:grid-cols-2'>
      {products.map((product) => (
        <li key={product.id}>
          <Link
            to={`/produtos/${product.id}`}
            className='flex min-h-11 items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-2.5 transition-colors outline-none hover:border-brand-400/40 hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-focus'
          >
            <ProductImage image={product.image} alt={product.name} className='size-12 shrink-0' />
            <span className='grid min-w-0 gap-1'>
              <span className='truncate text-[13.5px] font-medium text-fg'>{product.name}</span>
              <span className='flex flex-wrap items-center gap-2'>
                <span className='text-[13px] font-semibold text-brand-300'>
                  {formatBRL(product.priceCents)}
                </span>
                <Badge className='max-w-full truncate'>{product.category}</Badge>
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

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
        {message.products.length > 0 && <ProductCards products={message.products} />}
      </>
    );
  }

  // Em andamento: texto dos deltas (ou o parcial salvo, se a tela abriu no meio da resposta).
  const text = streamedText(stream) ?? message.content;
  const step = stream?.step ?? 'thinking';
  const showStep = !text || step === 'searching_products';
  return (
    <div className='grid gap-2'>
      {showStep && (
        <p className='flex items-center gap-2 text-[13.5px] text-fg-muted'>
          <Spinner className='text-brand-400' />
          {STEP_LABELS[step]}
        </p>
      )}
      {text && <Markdown content={text} />}
    </div>
  );
}

/** Bolha da timeline: pergunta do usuário (direita) ou resposta do assistente (esquerda). */
export const ChatMessage = memo(function ChatMessage({ message }: { message: ChatMessageDTO }) {
  if (message.role === 'user') {
    return (
      <li className='flex justify-end'>
        <div
          className={cn(
            'max-w-[85%] rounded-3xl rounded-br-xl bg-brand-400/15 px-4 py-3 text-[14px] leading-relaxed whitespace-pre-wrap text-fg ring-1 ring-brand-400/25 [overflow-wrap:anywhere] sm:max-w-[75%]',
            isOptimisticMessage(message) && 'opacity-80',
          )}
        >
          <span className='sr-only'>Você: </span>
          {message.content}
        </div>
      </li>
    );
  }

  return (
    <li className='flex gap-3' aria-busy={isAnswering(message) || undefined}>
      <span
        aria-hidden
        className='mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-400/10 text-brand-400 ring-1 ring-brand-400/20'
      >
        <Sparkles className='size-4' />
      </span>
      <div className='min-w-0 flex-1 rounded-3xl rounded-tl-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 sm:max-w-[85%] sm:flex-none'>
        <span className='sr-only'>Assistente: </span>
        <AssistantBody message={message} />
      </div>
    </li>
  );
});
