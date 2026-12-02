import { startTransition, useEffect, useRef, useState } from 'react';

import { APP_NAME } from '../../../app/layouts/brand-mark';
import { SkipLink } from '../../../app/layouts/skip-link';
import { AgentFlow } from '../components/agent-flow';
import { Faq } from '../components/faq';
import { FeatureGrid } from '../components/feature-grid';
import { FinalCta } from '../components/final-cta';
import { Hero } from '../components/hero';
import { HowItWorks } from '../components/how-it-works';
import { LandingFooter } from '../components/landing-footer';
import { LandingHeader } from '../components/landing-header';
import { useReveal } from '../hooks/use-reveal';

/**
 * §21.5 / RF-32 — landing page pública em `/`. Sem hooks de dados de feature (nenhuma requisição
 * além do `/me` que o `AuthProvider` já faz, RNF-16). `data-landing` liga o `scroll-padding-top` e a
 * rolagem suave do `globals.css` só nesta página.
 *
 * Desempenho (RNF-16): o primeiro commit monta só cabeçalho e hero; as seções abaixo da dobra
 * entram numa transição (renderização fatiada pelo React, sem tarefa longa na thread principal).
 */
export function LandingPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [belowFold, setBelowFold] = useState(false);

  useEffect(() => {
    startTransition(() => setBelowFold(true));
  }, []);

  // Link direto para uma âncora (`/#perguntas`): a seção só existe depois da transição.
  useEffect(() => {
    if (!belowFold || !window.location.hash) return;
    document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView();
  }, [belowFold]);

  useReveal(rootRef, belowFold);

  return (
    <div ref={rootRef} data-landing className='relative isolate min-h-dvh overflow-x-clip'>
      <title>{`${APP_NAME} — Catálogo de produtos com agente de IA`}</title>
      <SkipLink />
      <LandingHeader />
      <main id='conteudo' tabIndex={-1} className='outline-none'>
        <Hero />
        {belowFold && (
          <>
            <FeatureGrid />
            <HowItWorks />
            <AgentFlow />
            <Faq />
            <FinalCta />
          </>
        )}
      </main>
      {belowFold && <LandingFooter />}
    </div>
  );
}
