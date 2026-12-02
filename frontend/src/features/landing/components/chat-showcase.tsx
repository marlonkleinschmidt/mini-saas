import { Database, Pause, Play, SendHorizontal, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { IconButton, Markdown } from '../../../components/ui';
import { cn } from '../../../lib/cn';
import {
  AssistantBubble,
  AssistantStep,
  ProductCardList,
  UserBubble,
} from '../../chat/components/chat-bubbles';
import { SHOWCASE_SCENES } from '../content';
import { partialAnswer, stepOf, useShowcaseScript } from '../hooks/use-showcase-script';

const PILLS = [
  { label: 'Dados reais do catálogo', icon: Database, className: '-left-10 top-24' },
  {
    label: 'Só produtos da sua empresa',
    icon: ShieldCheck,
    className: '-right-6 bottom-32 animate-float-slow rotate-1 [animation-delay:-2.5s]',
  },
  {
    label: 'Resposta em tempo real',
    icon: Zap,
    className: '-bottom-6 left-6 -rotate-1 [animation-delay:-1.5s]',
  },
];

/** Monta com `data-visible="false"` e revela no quadro seguinte (cards que surgem com `.reveal`). */
function RevealOnMount({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div className='reveal' data-visible={visible}>
      {children}
    </div>
  );
}

/** Imitação visual do `ChatComposer` (sem campo real: nada aqui recebe foco). */
function FakeComposer({ text }: { text: string }) {
  return (
    <div className='border-t border-line p-3'>
      <div className='flex items-end gap-2 rounded-3xl border border-ink/10 bg-surface/80 p-2 shadow-float'>
        <div className='flex min-h-11 min-w-0 flex-1 items-center px-3 text-sm'>
          {text ? (
            <span className='truncate text-fg'>
              {text}
              <span className='ml-px inline-block h-4 w-px translate-y-0.5 bg-accent' />
            </span>
          ) : (
            <span className='truncate text-ink/50'>Pergunte sobre os produtos do catálogo</span>
          )}
        </div>
        <span
          className={cn(
            'mb-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity',
            !text && 'opacity-50',
          )}
        >
          <SendHorizontal className='size-4' />
        </span>
      </div>
    </div>
  );
}

/**
 * §21.5 — demonstração roteirizada do chat no hero (D-29): mesmos componentes visuais do chat real,
 * sem api nem LLM. A figura tem altura fixa (CLS); só a legenda é exposta a leitores de tela.
 */
export function ChatShowcase() {
  const figureRef = useRef<HTMLElement>(null);
  const { state, reducedMotion, paused, togglePaused } = useShowcaseScript(figureRef);
  const scene = SHOWCASE_SCENES[state.scene] ?? SHOWCASE_SCENES[0];
  if (!scene) return null;

  const sent = state.phase !== 'typing';
  const text = partialAnswer(state.scene, state.words);
  const step = stepOf(state.phase);
  const showStep = !text || step === 'searching_products';
  const composerText = sent ? '' : scene.question.slice(0, state.typed);

  return (
    <div className='relative mx-auto w-full max-w-xl'>
      {/* Pílulas flutuantes do hero do DS (≥ 1024 px). */}
      <div aria-hidden className='pointer-events-none absolute inset-0 z-20 hidden lg:block'>
        {PILLS.map(({ label, icon: Icon, className }) => (
          <div
            key={label}
            className={cn(
              'absolute flex animate-float items-center gap-2 rounded-full border border-brand-400/35 bg-surface/95 py-2 pr-3.5 pl-2 shadow-pill',
              className,
            )}
          >
            <span className='flex size-7 items-center justify-center rounded-full bg-brand-400/15 text-accent ring-1 ring-brand-400/25'>
              <Icon className='size-4' />
            </span>
            <span className='text-xs font-semibold whitespace-nowrap text-fg'>{label}</span>
          </div>
        ))}
      </div>

      <figure
        ref={figureRef}
        className='relative z-10 overflow-hidden rounded-[28px] border border-line bg-surface/95 shadow-panel'
      >
        <figcaption className='sr-only'>{scene.caption}</figcaption>

        <div className='flex h-14 items-center gap-3 border-b border-line pr-2.5 pl-5'>
          {/* Exceção da §22.4: os três pontos da "janela" do DS têm cores fixas nos dois temas. */}
          <span aria-hidden className='flex items-center gap-1.5'>
            <span className='size-2.5 rounded-full bg-red' />
            <span className='size-2.5 rounded-full bg-amber' />
            <span className='size-2.5 rounded-full bg-brand-400' />
          </span>
          <span aria-hidden className='flex-1 truncate text-center text-[12.5px] text-fg-muted'>
            Chat · Loja Exemplo
          </span>
          {reducedMotion ? (
            // Mantém o título centralizado sem o botão.
            <span aria-hidden className='size-9' />
          ) : (
            <IconButton
              variant='ghost'
              label='Pausar demonstração'
              aria-pressed={paused}
              onClick={togglePaused}
            >
              {paused ? <Play /> : <Pause />}
            </IconButton>
          )}
        </div>

        <div aria-hidden>
          <div className='flex h-[26rem] flex-col justify-end overflow-hidden px-4 py-5 contain-strict sm:h-[28rem] sm:px-5'>
            {sent ? (
              <ul key={state.scene} className='grid gap-4'>
                <UserBubble>{scene.question}</UserBubble>
                <AssistantBubble busy={state.phase !== 'done'}>
                  <div className='grid gap-2'>
                    {showStep && <AssistantStep step={step} />}
                    {text && <Markdown content={text} />}
                  </div>
                  {state.phase === 'done' && scene.products.length > 0 && (
                    <RevealOnMount>
                      <ProductCardList products={scene.products} />
                    </RevealOnMount>
                  )}
                </AssistantBubble>
              </ul>
            ) : (
              <div className='grid justify-items-center gap-3 pb-6 text-center'>
                <span className='flex size-11 items-center justify-center rounded-2xl bg-brand-400/10 text-accent ring-1 ring-brand-400/20'>
                  <Sparkles className='size-5' />
                </span>
                <p className='text-[15px] font-semibold text-fg'>Olá! Como posso ajudar?</p>
                <p className='max-w-xs text-[13px] leading-relaxed text-fg-muted'>
                  Pergunte sobre preços, categorias e disponibilidade dos produtos.
                </p>
              </div>
            )}
          </div>
          <FakeComposer text={composerText} />
        </div>
      </figure>
    </div>
  );
}
