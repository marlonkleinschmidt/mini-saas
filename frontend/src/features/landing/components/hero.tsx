import { ArrowRight, UsersRound } from 'lucide-react';
import { Link } from 'react-router';

import { buttonVariants, GlowOrb } from '../../../components/ui';

import { ChatShowcase } from './chat-showcase';

/** §21.5 — hero (padrão `#shell` do DS) com a demonstração do chat em destaque. */
export function Hero() {
  return (
    <section
      aria-labelledby='hero-titulo'
      className='relative overflow-hidden pt-32 pb-20 sm:pt-40 sm:pb-28 lg:pt-44 lg:pb-32'
    >
      <div aria-hidden className='pointer-events-none absolute inset-0'>
        <div className='absolute inset-x-0 -top-40 h-[820px] opacity-70 glow-radial' />
        {/* < 768 px o DS já desliga o `pulse-glow`; o orb some para poupar o blur de 900 px no
            celular (desempenho, RNF-16) — o `glow-radial` acima mantém o brilho. */}
        <GlowOrb
          variant='glow'
          className='top-[-10%] left-1/2 hidden h-[560px] w-[900px] -translate-x-1/2 md:block'
        />
        <div className='absolute inset-0 bg-[linear-gradient(to_bottom,transparent,var(--bg))]' />
      </div>

      <div className='relative mx-auto w-full max-w-6xl px-5 sm:px-8'>
        <div className='grid grid-cols-[minmax(0,1fr)] items-center gap-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-10'>
          <div className='max-w-[40rem]'>
            <p className='text-[11px] font-semibold tracking-[0.28em] text-accent uppercase'>
              Catálogo + agente de IA
            </p>
            <h1
              id='hero-titulo'
              className='mt-6 text-[38px] leading-[1.04] font-bold tracking-[-0.035em] text-balance text-fg sm:text-[50px] lg:text-[54px]'
            >
              Seu catálogo respondendo às perguntas{' '}
              {/* Degradê do título do DS; no claro, tons mais escuros da mesma escala para manter o
                  contraste de texto grande (≥ 3:1) sobre o fundo claro (decorativo, §22.4). */}
              <span className='bg-gradient-to-r from-brand-300 via-brand-400 to-brand-500 bg-clip-text text-transparent light:from-brand-500 light:via-brand-600 light:to-brand-700'>
                da equipe
              </span>
            </h1>
            <p className='mt-6 max-w-md text-[15px] leading-relaxed text-fg-muted sm:text-[17px]'>
              Cadastre seus produtos, convide sua equipe e deixe um agente de IA responder sobre
              preços, categorias e disponibilidade consultando os dados reais da sua empresa.
            </p>
            <div className='mt-9 flex flex-col gap-3 sm:flex-row sm:items-center'>
              <Link to='/cadastro' className={buttonVariants({ size: 'lg', className: 'group' })}>
                Criar conta da empresa
                <ArrowRight
                  aria-hidden
                  className='size-4 transition-transform duration-300 group-hover:translate-x-1'
                />
              </Link>
              <a
                href='#funcionalidades'
                className={buttonVariants({ variant: 'secondary', size: 'lg' })}
              >
                Ver funcionalidades
              </a>
            </div>
            <p className='mt-6 flex items-center gap-2 text-[13.5px] text-fg-muted'>
              <UsersRound aria-hidden className='size-4 shrink-0 text-accent' />
              Sua equipe entra por convite, com papéis e permissões.
            </p>
          </div>

          <ChatShowcase />
        </div>
      </div>
    </section>
  );
}
