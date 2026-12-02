import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';

import { buttonVariants } from '../../../components/ui';

/** §21.5 — CTA final (bloco `surface-cta` do DS). */
export function FinalCta() {
  return (
    <section aria-labelledby='cta-titulo' className='relative py-20 sm:py-28'>
      <div className='mx-auto w-full max-w-6xl px-5 sm:px-8'>
        <div className='reveal relative overflow-hidden rounded-[28px] border border-line px-6 py-16 text-center surface-cta sm:px-10 sm:py-20'>
          <h2
            id='cta-titulo'
            className='mx-auto max-w-3xl text-[30px] leading-[1.08] font-bold tracking-[-0.04em] text-balance text-fg sm:text-[44px]'
          >
            Comece pelo seu catálogo
          </h2>
          <p className='mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-fg-muted sm:text-base'>
            Crie a conta da empresa, cadastre ou importe os produtos e convide a equipe para
            perguntar ao agente.
          </p>
          <div className='mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row'>
            <Link to='/cadastro' className={buttonVariants({ size: 'lg', className: 'group' })}>
              Criar conta da empresa
              <ArrowRight
                aria-hidden
                className='size-4 transition-transform duration-300 group-hover:translate-x-1'
              />
            </Link>
            <Link to='/entrar' className={buttonVariants({ variant: 'secondary', size: 'lg' })}>
              Entrar
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
