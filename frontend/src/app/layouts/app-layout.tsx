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
import { NavLink, Outlet, useNavigate } from 'react-router';

import { Avatar, Drawer, IconButton, Input, PageSkeleton, Skeleton } from '../../components/ui';
import { useAuth } from '../../features/auth/components/auth-provider';
import { ROLE_LABELS } from '../../features/auth/role-labels';
import { cn } from '../../lib/cn';

import { BrandMark } from './brand-mark';
import { SkipLink } from './skip-link';

import type { Permission } from '@mini-saas/shared';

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
                  ? 'bg-brand-400/10 text-brand-300 ring-1 ring-brand-400/20'
                  : 'text-white/70 hover:bg-white/5 hover:text-fg',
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
    <form role='search' onSubmit={onSubmit} className='min-w-0 flex-1 sm:max-w-md'>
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

function UserSummary() {
  const { me } = useAuth();
  if (!me) return null;
  return (
    <div className='flex min-w-0 items-center gap-3'>
      <div className='hidden min-w-0 text-right md:block'>
        <p className='truncate text-[13px] font-semibold text-fg'>{me.user.name}</p>
        <p className='truncate text-xs text-fg-muted'>
          {me.tenant?.name}
          {me.user.role && ` · ${ROLE_LABELS[me.user.role]}`}
        </p>
      </div>
      <Avatar name={me.user.name} size='sm' />
    </div>
  );
}

/** §21.2 — sidebar fixa ≥ 1024 px; abaixo disso, drawer pelo botão hambúrguer. */
export function AppLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className='min-h-dvh lg:pl-64'>
      <SkipLink />

      <aside className='fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-white/[0.06] bg-night-950 lg:flex'>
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

      <header className='sticky top-0 z-30 border-b border-white/[0.07] bg-night-900/50 backdrop-blur-md'>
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
          <div className='ml-auto'>
            <UserSummary />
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

/** Esqueleto do AppLayout enquanto a sessão carrega (`RequireAuth`). */
export function AppLayoutSkeleton() {
  return (
    <div className='min-h-dvh lg:pl-64'>
      <aside
        aria-hidden
        className='fixed inset-y-0 left-0 hidden w-64 flex-col gap-3 border-r border-white/[0.06] p-6 lg:flex'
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
        className='flex h-16 items-center gap-3 border-b border-white/[0.07] px-4 sm:px-6 lg:px-8'
      >
        <Skeleton className='h-11 w-full max-w-md' />
      </div>
      <div className='mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 sm:py-10'>
        <PageSkeleton />
      </div>
    </div>
  );
}
