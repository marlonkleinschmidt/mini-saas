import { ArrowDown } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { Button } from '../../../components/ui';
import { isAnswering } from '../hooks/use-chat';

import { ChatMessage } from './chat-message';

import type { ChatMessageDTO } from '@mini-saas/shared';

// Distância (px) do fim considerada "no fim" e do topo que dispara a página anterior.
const BOTTOM_THRESHOLD = 80;
const TOP_THRESHOLD = 160;

interface MessageListProps {
  messages: ChatMessageDTO[];
  hasOlder: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  /** Muda a cada envio do usuário: rola para o fim mesmo se ele estava lendo o histórico. */
  followSignal: number;
  /** Conteúdo acima das mensagens (ex.: erro ao carregar as antigas). */
  header?: ReactNode;
}

/** Texto anunciado ao concluir: sem marcas de Markdown. */
function plainText(content: string): string {
  return content.replace(/[*_`#>]/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
}

/**
 * §21.3 — rolagem automática só se o usuário está no fim (botão "Ir para o fim" caso contrário),
 * histórico paginado ao rolar para cima mantendo a posição e `aria-live` que anuncia apenas a
 * resposta concluída (não cada delta).
 */
export function MessageList({
  messages,
  hasOlder,
  loadingOlder,
  onLoadOlder,
  followSignal,
  header,
}: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const [atBottom, setAtBottom] = useState(true);
  const [announcement, setAnnouncement] = useState('');

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    const element = scrollRef.current;
    if (!element) return;
    stickToBottom.current = true;
    setAtBottom(true);
    element.scrollTo({ top: element.scrollHeight, behavior });
  }, []);

  // Qualquer mudança de altura (nova mensagem, delta, imagem do card) segue o fim se estava nele.
  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const observer = new ResizeObserver(() => {
      const element = scrollRef.current;
      if (element && stickToBottom.current) element.scrollTop = element.scrollHeight;
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (followSignal > 0) scrollToBottom();
  }, [followSignal, scrollToBottom]);

  // Página mais antiga entrou no topo: mantém na tela a mensagem que o usuário estava lendo.
  const firstId = messages[0]?.id;
  const distanceFromBottom = useRef<number | null>(null);
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element || distanceFromBottom.current === null) return;
    element.scrollTop = element.scrollHeight - distanceFromBottom.current;
    distanceFromBottom.current = null;
  }, [firstId]);

  const loadOlder = useCallback(() => {
    const element = scrollRef.current;
    if (!element || !hasOlder || loadingOlder) return;
    distanceFromBottom.current = element.scrollHeight - element.scrollTop;
    onLoadOlder();
  }, [hasOlder, loadingOlder, onLoadOlder]);

  // Primeira página não preenche a área (sem barra de rolagem): busca mais até preencher.
  useEffect(() => {
    const element = scrollRef.current;
    if (element && element.scrollHeight <= element.clientHeight) loadOlder();
  }, [messages.length, loadOlder]);

  function onScroll() {
    const element = scrollRef.current;
    if (!element) return;
    const bottom =
      element.scrollHeight - element.scrollTop - element.clientHeight <= BOTTOM_THRESHOLD;
    stickToBottom.current = bottom;
    setAtBottom(bottom);
    if (element.scrollTop <= TOP_THRESHOLD) loadOlder();
  }

  // Anuncia a resposta que acabou de terminar (transição em andamento → concluída/falha).
  const answering = useRef(new Set<string>());
  useEffect(() => {
    for (const message of messages) {
      if (isAnswering(message)) {
        answering.current.add(message.id);
      } else if (answering.current.delete(message.id)) {
        setAnnouncement(
          message.status === 'failed'
            ? `Falha na resposta: ${message.error?.message ?? ''}`
            : `Resposta do assistente: ${plainText(message.content)}`,
        );
      }
    }
  }, [messages]);

  return (
    <div className='relative min-h-0 flex-1'>
      <div
        ref={scrollRef}
        onScroll={onScroll}
        tabIndex={0}
        role='region'
        aria-label='Mensagens da conversa'
        className='relative h-full overflow-y-auto overscroll-contain outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-inset'
      >
        <div ref={contentRef} className='mx-auto grid w-full max-w-3xl gap-5 px-4 py-6 sm:px-6'>
          {header}
          {hasOlder && (
            <div className='flex justify-center'>
              <Button variant='ghost' size='sm' loading={loadingOlder} onClick={loadOlder}>
                Carregar mensagens anteriores
              </Button>
            </div>
          )}
          <ol className='grid gap-5'>
            {messages.map((message) => (
              <ChatMessage key={message.id} message={message} />
            ))}
          </ol>
        </div>
      </div>

      <div aria-live='polite' className='sr-only'>
        {announcement}
      </div>

      {!atBottom && (
        <Button
          variant='secondary'
          size='sm'
          onClick={() =>
            // O CSS de prefers-reduced-motion não alcança a rolagem feita por JS.
            scrollToBottom(
              window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
            )
          }
          className='absolute bottom-4 left-1/2 -translate-x-1/2 bg-night-900/90 shadow-float'
        >
          <ArrowDown className='size-4' />
          Ir para o fim
        </Button>
      )}
    </div>
  );
}
