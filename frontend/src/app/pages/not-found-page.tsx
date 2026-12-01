import { Compass } from 'lucide-react';
import { Link } from 'react-router';

import { buttonVariants, EmptyState, GlowOrb } from '../../components/ui';

/** §21.1 — 404 amigável (fora dos layouts). */
export function NotFoundPage() {
  return (
    <main
      id='conteudo'
      className='relative isolate grid min-h-dvh place-items-center overflow-hidden px-5'
    >
      <GlowOrb className='top-1/4 left-1/2 -z-10 h-64 w-[36rem] max-w-full -translate-x-1/2' />
      <div className='w-full max-w-md'>
        <p className='mb-4 text-center text-[11px] font-semibold tracking-[0.28em] text-brand-400 uppercase'>
          Erro 404
        </p>
        <EmptyState
          icon={<Compass />}
          title='Página não encontrada'
          description='O endereço pode ter sido digitado errado ou a página não existe mais.'
          action={
            <Link to='/' className={buttonVariants()}>
              Voltar ao início
            </Link>
          }
          className='border-solid bg-night-900/70'
        />
      </div>
    </main>
  );
}
