import { useSyncExternalStore } from 'react';

/**
 * Preferência de tema por dispositivo (D-28, §21.4). O tema resolvido já foi aplicado no <html>
 * antes do primeiro paint por `public/theme-init.js`; este módulo assume a partir daí. Nenhum
 * componente lê `prefers-color-scheme` ou `data-theme` por conta própria: CSS usa a camada
 * semântica e JS (raro) usa `useTheme().resolved`.
 */
export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

// Mesma chave e mesmas cores de `public/theme-init.js` — mantenha os dois arquivos em sincronia.
export const THEME_STORAGE_KEY = 'mini-saas:theme';
const THEME_COLORS: Record<ResolvedTheme, string> = { dark: '#080D0D', light: '#f5fcfb' };

interface ThemeState {
  preference: ThemePreference;
  resolved: ResolvedTheme;
}

const systemLight = window.matchMedia('(prefers-color-scheme: light)');
const listeners = new Set<() => void>();

function readPreference(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : 'system';
  } catch {
    // Armazenamento bloqueado: vale "Sistema", sem erro (§21.4).
    return 'system';
  }
}

function resolve(preference: ThemePreference): ResolvedTheme {
  if (preference !== 'system') return preference;
  return systemLight.matches ? 'light' : 'dark';
}

function applyToDocument(resolved: ResolvedTheme) {
  const root = document.documentElement;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', THEME_COLORS[resolved]);
  if (root.dataset.theme === resolved) return;
  // Um quadro sem transições para a troca não animar as cores (RNF-15; regra em globals.css).
  root.setAttribute('data-theme-switching', '');
  root.dataset.theme = resolved;
  root.style.colorScheme = resolved;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => root.removeAttribute('data-theme-switching')),
  );
}

let state: ThemeState = (() => {
  const preference = readPreference();
  return { preference, resolved: resolve(preference) };
})();

function update(preference: ThemePreference) {
  const resolved = resolve(preference);
  applyToDocument(resolved);
  if (preference === state.preference && resolved === state.resolved) return;
  state = { preference, resolved };
  listeners.forEach((listener) => listener());
}

let initialized = false;

/** Acompanha o sistema operacional (preferência "Sistema") e as outras abas. Chamado no `main.tsx`. */
export function initTheme() {
  if (initialized) return;
  initialized = true;
  update(state.preference);
  systemLight.addEventListener('change', () => update(state.preference));
  window.addEventListener('storage', (event) => {
    // `key === null`: o localStorage foi limpo em outra aba.
    if (event.key === THEME_STORAGE_KEY || event.key === null) update(readPreference());
  });
}

function setPreference(preference: ThemePreference) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Sem armazenamento a escolha vale só até recarregar.
  }
  update(preference);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => state;

export function useTheme() {
  const { preference, resolved } = useSyncExternalStore(subscribe, getSnapshot);
  return { preference, resolved, setPreference };
}
