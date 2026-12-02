import { Suspense } from 'react';
import { Outlet } from 'react-router';

import { Badge, PageSkeleton } from '../../components/ui';
import { UserMenu } from '../../features/auth/components/user-menu';

import { BrandMark } from './brand-mark';
import { SkipLink } from './skip-link';
import { ThemeMenu } from './theme-menu';

/** §21.2 — variante simplificada para o superadmin: só topbar e conteúdo. */
export function PlatformLayout() {
  return (
    <div className='min-h-dvh'>
      <SkipLink />
      <header className='sticky top-0 z-30 border-b border-ink/[0.07] bg-surface/50 backdrop-blur-md'>
        <div className='mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-5 sm:px-8'>
          <BrandMark to='/plataforma' />
          <Badge variant='outline' className='max-sm:hidden'>
            Plataforma
          </Badge>
          <div className='ml-auto flex min-w-0 items-center gap-2'>
            <ThemeMenu />
            <UserMenu />
          </div>
        </div>
      </header>
      <main
        id='conteudo'
        tabIndex={-1}
        className='mx-auto w-full max-w-6xl px-5 py-8 outline-none sm:px-8 sm:py-10'
      >
        <Suspense fallback={<PageSkeleton />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
