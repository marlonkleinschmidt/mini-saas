import { Sparkles } from 'lucide-react';
import { Link } from 'react-router';

import { Badge, Spinner } from '../../../components/ui';
import { cn } from '../../../lib/cn';
import { formatBRL } from '../../../lib/format';
import { ProductImage } from '../../products/components/product-image';

import type { ChatStep, ProductSummaryDTO } from '@mini-saas/shared';
import type { ReactNode } from 'react';

/*
 * Partes puramente visuais do chat (§21.5): usadas pelo `ChatMessage` e pela demonstração da landing,
 * para que as duas não divirjam. Sem hooks de dados, api nem stores.
 */

const STEP_LABELS: Record<ChatStep, string> = {
  thinking: 'Pensando...',
  searching_products: 'Consultando produtos...',
  writing: 'Escrevendo...',
};

/** Pergunta do usuário (direita). */
export function UserBubble({
  children,
  dimmed = false,
  className,
}: {
  children: ReactNode;
  /** Mensagem otimista ainda não confirmada pelo servidor. */
  dimmed?: boolean;
  className?: string;
}) {
  return (
    <li className={cn('flex justify-end', className)}>
      <div
        className={cn(
          'max-w-[85%] rounded-3xl rounded-br-xl bg-brand-400/15 px-4 py-3 text-[14px] leading-relaxed whitespace-pre-wrap text-fg ring-1 ring-brand-400/25 [overflow-wrap:anywhere] sm:max-w-[75%]',
          dimmed && 'opacity-80',
        )}
      >
        <span className='sr-only'>Você: </span>
        {children}
      </div>
    </li>
  );
}

/** Resposta do assistente (esquerda): avatar + contêiner. */
export function AssistantBubble({
  children,
  busy = false,
  className,
}: {
  children: ReactNode;
  /** Resposta em andamento (`aria-busy`). */
  busy?: boolean;
  className?: string;
}) {
  return (
    <li className={cn('flex gap-3', className)} aria-busy={busy || undefined}>
      <span
        aria-hidden
        className='mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-400/10 text-accent ring-1 ring-brand-400/20'
      >
        <Sparkles className='size-4' />
      </span>
      <div className='min-w-0 flex-1 rounded-3xl rounded-tl-xl border border-ink/[0.07] bg-ink/[0.03] px-4 py-3 sm:max-w-[85%] sm:flex-none'>
        <span className='sr-only'>Assistente: </span>
        {children}
      </div>
    </li>
  );
}

/** Indicador de etapa da resposta ("Pensando...", "Consultando produtos...", "Escrevendo..."). */
export function AssistantStep({ step }: { step: ChatStep }) {
  return (
    <p className='flex items-center gap-2 text-[13.5px] text-fg-muted'>
      <Spinner className='text-accent' />
      {STEP_LABELS[step]}
    </p>
  );
}

const productCardClass =
  'flex min-h-11 items-center gap-3 rounded-2xl border border-ink/[0.08] bg-ink/[0.03] p-2.5';

function ProductCardBody({ product }: { product: ProductSummaryDTO }) {
  return (
    <>
      <ProductImage image={product.image} alt={product.name} className='size-12 shrink-0' />
      <span className='grid min-w-0 gap-1'>
        <span className='truncate text-[13.5px] font-medium text-fg'>{product.name}</span>
        <span className='flex flex-wrap items-center gap-2'>
          <span className='text-[13px] font-semibold text-accent'>
            {formatBRL(product.priceCents)}
          </span>
          <Badge className='max-w-full truncate'>{product.category}</Badge>
        </span>
      </span>
    </>
  );
}

/** Cards dos produtos citados na resposta (link para o detalhe quando `linkProducts`). */
export function ProductCardList({
  products,
  linkProducts = false,
  itemClassName,
}: {
  products: ProductSummaryDTO[];
  linkProducts?: boolean;
  itemClassName?: string;
}) {
  return (
    <ul aria-label='Produtos citados' className='mt-3 grid gap-2 sm:grid-cols-2'>
      {products.map((product) => (
        <li key={product.id} className={itemClassName}>
          {linkProducts ? (
            <Link
              to={`/produtos/${product.id}`}
              className={cn(
                productCardClass,
                'transition-colors outline-none hover:border-brand-400/40 hover:bg-ink/[0.06] focus-visible:ring-2 focus-visible:ring-focus',
              )}
            >
              <ProductCardBody product={product} />
            </Link>
          ) : (
            <div className={productCardClass}>
              <ProductCardBody product={product} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
