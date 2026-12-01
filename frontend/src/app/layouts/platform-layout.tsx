import { Suspense } from 'react';
import { Outlet } from 'react-router';

import { Avatar, Badge, PageSkeleton } from '../../components/ui';
import { useAuth } from '../../features/auth/components/auth-provider';

import { BrandMark } from './brand-mark';
import { SkipLink } from './skip-link';

/** §21.2 — variante simplificada para o superadmin: só topbar e conteúdo. */
export function PlatformLayout() {
  const { me } = useAuth();
  return (
    <div className='min-h-dvh'>
      <SkipLink />
      <header className='sticky top-0 z-30 border-b border-white/[0.07] bg-night-900/50 backdrop-blur-md'>
        <div className='mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-5 sm:px-8'>
          <BrandMark to='/plataforma' />
          <Badge variant='outline' className='max-sm:hidden'>
            Plataforma
          </Badge>
          {me && (
            <div className='ml-auto flex min-w-0 items-center gap-3'>
              <span className='hidden truncate text-[13px] font-semibold text-fg sm:block'>
                {me.user.name}
              </span>
              <Avatar name={me.user.name} size='sm' />
            </div>
          )}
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
