import { CHAT_USER_MESSAGE_MAX_LENGTH } from '@mini-saas/shared';
import { SendHorizontal } from 'lucide-react';
import { useId, useLayoutEffect, useRef, type FormEvent, type KeyboardEvent } from 'react';

import { IconButton, Textarea } from '../../../components/ui';
import { cn } from '../../../lib/cn';
import { formatNumber } from '../../../lib/format';

// Altura máxima do campo antes de rolar (≈ 8 linhas).
const MAX_HEIGHT_PX = 200;

interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (message: string) => void;
  /** Conversa respondendo ou envio em andamento: dá para digitar, não para enviar. */
  busy: boolean;
}

/**
 * §21.3 — textarea autoexpansível; Enter envia, Shift+Enter quebra linha; contador de 2000
 * caracteres; envio bloqueado enquanto a conversa responde (o resto da tela continua navegável).
 */
export function ChatComposer({ value, onChange, onSubmit, busy }: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const hintId = useId();
  const message = value.trim();
  const canSend = !busy && message.length > 0;

  useLayoutEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, [value]);

  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (canSend) onSubmit(message);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  const nearLimit = value.length > CHAT_USER_MESSAGE_MAX_LENGTH * 0.9;

  return (
    <form onSubmit={submit} className='mx-auto w-full max-w-3xl px-4 pb-4 sm:px-6'>
      <div className='flex items-end gap-2 rounded-3xl border border-white/10 bg-night-900/80 p-2 shadow-float backdrop-blur-md focus-within:border-brand-400/50'>
        <Textarea
          ref={textareaRef}
          rows={1}
          value={value}
          maxLength={CHAT_USER_MESSAGE_MAX_LENGTH}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder='Pergunte sobre os produtos do catálogo'
          aria-label='Mensagem para o assistente'
          aria-describedby={hintId}
          // Teclado virtual aberto sozinho cobriria a conversa no celular.
          autoFocus={window.matchMedia('(pointer: fine)').matches}
          className='min-h-11 resize-none border-0 bg-transparent py-2.5 focus-visible:ring-0'
        />
        <IconButton
          type='submit'
          label='Enviar mensagem'
          variant='primary'
          disabled={!canSend}
          className='mb-0.5 size-10 pointer-coarse:size-11'
        >
          <SendHorizontal />
        </IconButton>
      </div>
      <div
        id={hintId}
        className='mt-2 flex items-center justify-between gap-3 px-3 text-[12px] text-fg-muted'
      >
        <span>
          {busy
            ? 'Aguarde a resposta terminar para enviar.'
            : 'Enter envia · Shift+Enter quebra linha'}
        </span>
        <span className={cn('tabular-nums', nearLimit && 'text-warning')}>
          {formatNumber(value.length)}/{formatNumber(CHAT_USER_MESSAGE_MAX_LENGTH)}
        </span>
      </div>
    </form>
  );
}
