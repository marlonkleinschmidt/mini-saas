import { useCallback, useEffect, useState, useSyncExternalStore, type RefObject } from 'react';

import { SHOWCASE_SCENES, SHOWCASE_TIMING } from '../content';

import type { ChatStep } from '@mini-saas/shared';

/**
 * Fase da cena: `typing` (texto no compositor) → `thinking` → `searching` → `writing` (palavra a
 * palavra) → `done` (cards + pausa) → próxima cena.
 */
export type ShowcasePhase = 'typing' | 'thinking' | 'searching' | 'writing' | 'done';

export interface ShowcaseState {
  scene: number;
  phase: ShowcasePhase;
  /** Caracteres da pergunta já digitados no compositor. */
  typed: number;
  /** Palavras da resposta já exibidas. */
  words: number;
}

/** Tokens da resposta (palavras e espaços, preservando as quebras de linha do Markdown). */
const SCENE_TOKENS = SHOWCASE_SCENES.map((scene) => scene.answer.split(/(\s+)/));
const SCENE_WORDS = SCENE_TOKENS.map((tokens) => tokens.filter((t) => t.trim()).length);

const INITIAL: ShowcaseState = { scene: 0, phase: 'typing', typed: 0, words: 0 };
/** Estado final estático da cena 1 (prefers-reduced-motion). */
const FINAL_FIRST_SCENE: ShowcaseState = {
  scene: 0,
  phase: 'done',
  typed: 0,
  words: SCENE_WORDS[0] ?? 0,
};

/** Próximo estado e quanto esperar até ele (máquina de estados da demonstração). */
function next(state: ShowcaseState): { state: ShowcaseState; delay: number } {
  const t = SHOWCASE_TIMING;
  const scene = SHOWCASE_SCENES[state.scene];
  if (!scene) return { state: INITIAL, delay: 0 };
  switch (state.phase) {
    case 'typing':
      return state.typed < scene.question.length
        ? { state: { ...state, typed: state.typed + 1 }, delay: t.typeChar }
        : { state: { ...state, phase: 'thinking' }, delay: t.beforeSend };
    case 'thinking':
      return { state: { ...state, phase: 'searching' }, delay: t.thinking };
    case 'searching':
      return { state: { ...state, phase: 'writing' }, delay: t.searching };
    case 'writing':
      return state.words < (SCENE_WORDS[state.scene] ?? 0)
        ? {
            state: { ...state, words: state.words + 1 },
            delay: state.words === 0 ? t.writingStart : t.word,
          }
        : { state: { ...state, phase: 'done' }, delay: t.word };
    case 'done':
      return {
        state: { ...INITIAL, scene: (state.scene + 1) % SHOWCASE_SCENES.length },
        delay: t.hold,
      };
  }
}

/** Texto parcial da resposta com as primeiras `words` palavras. */
export function partialAnswer(scene: number, words: number): string {
  const tokens = SCENE_TOKENS[scene] ?? [];
  let seen = 0;
  let end = 0;
  for (; end < tokens.length && seen < words; end++) {
    if (tokens[end]?.trim()) seen++;
  }
  return tokens.slice(0, end).join('');
}

/** Etapa exibida pela bolha do assistente (mesmos rótulos do chat real). */
export function stepOf(phase: ShowcasePhase): ChatStep {
  return phase === 'thinking'
    ? 'thinking'
    : phase === 'searching'
      ? 'searching_products'
      : 'writing';
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

const getReducedMotion = () => window.matchMedia(REDUCED_MOTION).matches;

function subscribeVisibility(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}

const getPageVisible = () => document.visibilityState === 'visible';

/**
 * §21.5 — roteiro da demonstração do chat: um único `setTimeout` encadeado (limpo a cada passo e
 * no unmount). Para quando o usuário pausa, a aba fica oculta (`visibilitychange`) ou a janela sai
 * da viewport (`IntersectionObserver`), e retoma de onde parou. Com `prefers-reduced-motion`
 * mostra o estado final da cena 1, sem animação.
 */
export function useShowcaseScript(targetRef: RefObject<HTMLElement | null>) {
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion);
  const pageVisible = useSyncExternalStore(subscribeVisibility, getPageVisible);
  const [inView, setInView] = useState(true);
  const [paused, setPaused] = useState(false);
  const [state, setState] = useState<ShowcaseState>(INITIAL);

  useEffect(() => {
    const element = targetRef.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) =>
      setInView(entry?.isIntersecting ?? true),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [targetRef]);

  const running = !reducedMotion && !paused && pageVisible && inView;

  useEffect(() => {
    if (!running) return;
    const step = next(state);
    const timer = window.setTimeout(() => setState(step.state), step.delay);
    return () => window.clearTimeout(timer);
  }, [running, state]);

  const togglePaused = useCallback(() => setPaused((value) => !value), []);

  return {
    state: reducedMotion ? FINAL_FIRST_SCENE : state,
    reducedMotion,
    paused,
    togglePaused,
  };
}
