import { Suspense } from 'react';
import { Outlet } from 'react-router';

import { GlowOrb, Skeleton } from '../../components/ui';

import { BrandMark } from './brand-mark';
import { SkipLink } from './skip-link';
import { ThemeMenu } from './theme-menu';

/** §21.3 — card central sobre o fundo com orbs decorativos do DS. */
export function PublicLayout() {
  return (
    <div className='relative isolate flex min-h-dvh flex-col overflow-hidden'>
      <SkipLink />
      <div
        aria-hidden
        className='pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] glow-radial'
      />
      <GlowOrb variant='teal' className='-top-32 -left-24 -z-10 size-80 sm:size-[28rem]' />
      <GlowOrb variant='glow' className='-right-20 bottom-0 -z-10 size-72 sm:size-96' />

      <header className='mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-5 pt-6 sm:px-8'>
        <BrandMark />
        <ThemeMenu />
      </header>

      <main
        id='conteudo'
        tabIndex={-1}
        className='mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-10 outline-none'
      >
        <div className='rounded-3xl border border-ink/10 bg-surface/90 p-6 shadow-panel backdrop-blur-md sm:p-8'>
          <Suspense
            fallback={
              <div role='status' aria-label='Carregando' className='grid gap-4'>
                <Skeleton className='h-7 w-40' />
                <Skeleton className='h-11 w-full' />
                <Skeleton className='h-11 w-full' />
                <Skeleton className='h-11 w-full rounded-full' />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
