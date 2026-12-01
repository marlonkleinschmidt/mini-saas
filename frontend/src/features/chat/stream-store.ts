// Estado efêmero das respostas em andamento (§16.3): etapa atual e deltas de texto indexados por
// `seq`. Fica fora do cache do TanStack Query para sobreviver a um refetch da timeline e à troca de
// tela; é descartado quando a resposta termina, falha ou é refeita (o `seq` recomeça em 0).
import { useSyncExternalStore } from 'react';

import type { ChatStep } from '@mini-saas/shared';

export interface StreamState {
  step?: ChatStep;
  /** `chunks[seq] = delta`; buracos ficam `undefined` até o delta atrasado chegar. */
  chunks: (string | undefined)[];
}

const streams = new Map<string, StreamState>();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setStreamStep(messageId: string, step: ChatStep) {
  const current = streams.get(messageId);
  if (current?.step === step) return;
  streams.set(messageId, { chunks: current?.chunks ?? [], step });
  emit();
}

export function appendStreamDelta(messageId: string, seq: number, delta: string) {
  const current = streams.get(messageId);
  const chunks = [...(current?.chunks ?? [])];
  chunks[seq] = delta;
  streams.set(messageId, { ...current, chunks });
  emit();
}

export function clearStream(messageId: string) {
  if (streams.delete(messageId)) emit();
}

export function useStream(messageId: string): StreamState | undefined {
  return useSyncExternalStore(subscribe, () => streams.get(messageId));
}

/**
 * Texto recebido em ordem: só a sequência contínua a partir do `seq` 0 (delta fora de ordem espera o
 * anterior). Sem o início (a tela abriu no meio da resposta) devolve `null` — vale o conteúdo
 * parcial salvo no servidor.
 */
export function streamedText(stream: StreamState | undefined): string | null {
  if (!stream || stream.chunks[0] === undefined) return null;
  let text = '';
  for (const chunk of stream.chunks) {
    if (chunk === undefined) break;
    text += chunk;
  }
  return text;
}
