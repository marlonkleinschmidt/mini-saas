import { useEffect, type RefObject } from 'react';

/**
 * §21.5 — movimento de entrada do DS: um único `IntersectionObserver` para a página marca cada
 * `.reveal` com `data-visible="true"` ao entrar na viewport e para de observá-lo. Com
 * `prefers-reduced-motion` a regra do `globals.css` já deixa o conteúdo visível. `ready`: só
 * observa quando as seções já estão no DOM (montadas numa transição, ver `LandingPage`).
 */
export function useReveal(rootRef: RefObject<HTMLElement | null>, ready: boolean) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !ready) return;
    const elements = root.querySelectorAll<HTMLElement>('.reveal:not([data-visible="true"])');
    if (typeof IntersectionObserver === 'undefined') {
      elements.forEach((element) => (element.dataset.visible = 'true'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.visible = 'true';
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [rootRef, ready]);
}
