import { useEffect, useRef, useState } from 'react';

/**
 * Campo digitável ligado a um parâmetro da URL: mostra o valor local na hora e grava na URL após
 * `delayMs` (debounce de 300 ms, §21.3). Se a URL mudar por fora (ex.: "Limpar filtros", busca da
 * topbar), o campo acompanha.
 */
export function useDebouncedUrlValue<T>(
  urlValue: T,
  push: (value: T) => void,
  delayMs = 300,
): [T, (value: T) => void] {
  const [value, setValue] = useState(urlValue);
  const [previousUrlValue, setPreviousUrlValue] = useState(urlValue);
  const timer = useRef<number | undefined>(undefined);

  if (urlValue !== previousUrlValue) {
    setPreviousUrlValue(urlValue);
    setValue(urlValue);
  }

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function onChange(next: T) {
    setValue(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => push(next), delayMs);
  }

  return [value, onChange];
}
