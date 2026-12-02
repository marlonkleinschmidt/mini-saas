import {
  ListChecks,
  Menu,
  MessagesSquare,
  Package,
  Search,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Suspense, useState, type FormEvent } from 'react';
import { NavLink, Outlet, useMatches, useNavigate } from 'react-router';

import { Drawer, IconButton, Input, PageSkeleton, Skeleton } from '../../components/ui';
import { useAuth } from '../../features/auth/components/auth-provider';
import { UserMenu } from '../../features/auth/components/user-menu';
import { NotificationBell } from '../../features/notifications/components/notification-bell';
import { cn } from '../../lib/cn';

import { BrandMark } from './brand-mark';
import { SkipLink } from './skip-link';
import { ThemeMenu } from './theme-menu';

import type { Permission } from '@mini-saas/shared';

/** `handle` das rotas filhas: `fullScreen` ocupa toda a área abaixo da topbar (ex.: chat). */
export interface AppRouteHandle {
  fullScreen?: boolean;
}

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Item visível só com a permissão (ex.: Equipe para owner/admin). */
  permission?: Permission;
}

// §21.2 — Produtos, Chat, Tarefas, Equipe*, Configurações.
const NAV_ITEMS: NavItem[] = [
  { to: '/produtos', label: 'Produtos', icon: Package },
  { to: '/chat', label: 'Chat', icon: MessagesSquare },
  { to: '/tarefas', label: 'Tarefas', icon: ListChecks },
  { to: '/equipe', label: 'Equipe', icon: Users, permission: 'users:read' },
  { to: '/configuracoes/perfil', label: 'Configurações', icon: Settings },
];

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { can } = useAuth();
  return (
    <nav aria-label='Principal' className='grid gap-1 p-3'>
      {NAV_ITEMS.filter((item) => !item.permission || can(item.permission)).map(
        ({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex min-h-11 items-center gap-3 rounded-2xl px-4 text-[14px] font-medium transition-colors',
                isActive
                  ? 'bg-brand-400/10 text-accent ring-1 ring-brand-400/20'
                  : 'text-ink/70 hover:bg-ink/5 hover:text-fg',
              )
            }
          >
            <Icon aria-hidden className='size-[18px] shrink-0' />
            {label}
          </NavLink>
        ),
      )}
    </nav>
  );
}

/** Busca rápida: leva para a listagem de produtos com `?q=` (filtros na URL, §21.3). */
function QuickSearch() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = query.trim();
    void navigate(q ? `/produtos?q=${encodeURIComponent(q)}` : '/produtos');
  }

  return (
    <form
      role='search'
      onSubmit={(event) => void onSubmit(event)}
      className='min-w-0 flex-1 sm:max-w-md'
    >
      <label htmlFor='busca-rapida' className='sr-only'>
        Buscar produtos
      </label>
      <Input
        id='busca-rapida'
        type='search'
        placeholder='Buscar produtos'
        value={query}
        maxLength={100}
        onChange={(event) => setQuery(event.target.value)}
        leadingIcon={<Search />}
      />
    </form>
  );
}

/** §21.2 — sidebar fixa ≥ 1024 px; abaixo disso, drawer pelo botão hambúrguer. */
export function AppLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const fullScreen = useMatches().some(
    (match) => (match.handle as AppRouteHandle | undefined)?.fullScreen,
  );

  return (
    <div className={cn('min-h-dvh lg:pl-64', fullScreen && 'flex h-dvh flex-col')}>
      <SkipLink />

      <aside className='fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-ink/[0.06] bg-bg lg:flex'>
        <div className='flex h-16 items-center px-6'>
          <BrandMark to='/produtos' />
        </div>
        <SidebarNav />
      </aside>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title='Menu de navegação'
        hideTitle
        header={<BrandMark to='/produtos' />}
      >
        <SidebarNav onNavigate={() => setDrawerOpen(false)} />
      </Drawer>

      <header className='sticky top-0 z-30 border-b border-ink/[0.07] bg-surface/50 backdrop-blur-md'>
        <div className='flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8'>
          <IconButton
            label='Abrir menu'
            className='lg:hidden'
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(true)}
          >
            <Menu />
          </IconButton>
          <QuickSearch />
          <div className='ml-auto flex items-center gap-2'>
            <ThemeMenu />
            <NotificationBell />
            <UserMenu />
          </div>
        </div>
      </header>

      <main
        id='conteudo'
        tabIndex={-1}
        className={
          fullScreen
            ? 'flex min-h-0 flex-1 flex-col outline-none'
            : 'mx-auto w-full max-w-6xl px-5 py-8 outline-none sm:px-8 sm:py-10'
        }
      >
        <Suspense fallback={<PageSkeleton />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}

/** Esqueleto do AppLayout enquanto a sessão carrega (`RequireAuth`). */
export function AppLayoutSkeleton() {
  return (
    <div className='min-h-dvh lg:pl-64'>
      <aside
        aria-hidden
        className='fixed inset-y-0 left-0 hidden w-64 flex-col gap-3 border-r border-ink/[0.06] p-6 lg:flex'
      >
        <Skeleton className='h-8 w-32' />
        <div className='mt-6 grid gap-2'>
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className='h-11 w-full rounded-2xl' />
          ))}
        </div>
      </aside>
      <div
        aria-hidden
        className='flex h-16 items-center gap-3 border-b border-ink/[0.07] px-4 sm:px-6 lg:px-8'
      >
        <Skeleton className='h-11 w-full max-w-md' />
      </div>
      <div className='mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 sm:py-10'>
        <PageSkeleton />
      </div>
    </div>
  );
}
