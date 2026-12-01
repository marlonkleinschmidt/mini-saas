import { Building2, ChevronDown, LogOut, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router';

import { Avatar, Dropdown, Spinner, type DropdownItem } from '../../../components/ui';
import { useSignOut } from '../hooks/use-sign-out';
import { ROLE_LABELS } from '../role-labels';

import { useAuth } from './auth-provider';

/** §21.2 — menu do usuário na topbar: nome, empresa, papel, atalhos de configurações e sair. */
export function UserMenu() {
  const { me } = useAuth();
  const navigate = useNavigate();
  const { signOut, isSigningOut } = useSignOut();
  if (!me) return null;

  const { user, tenant } = me;
  const subtitle = [tenant?.name, user.role ? ROLE_LABELS[user.role] : 'Superadmin']
    .filter(Boolean)
    .join(' · ');

  // As telas de configurações ficam no AppLayout (exigem empresa); o superadmin só sai.
  const items: DropdownItem[] = [
    ...(tenant
      ? [
          {
            label: 'Meu perfil',
            icon: <UserRound />,
            onSelect: () => void navigate('/configuracoes/perfil'),
          },
          {
            label: 'Empresa',
            icon: <Building2 />,
            onSelect: () => void navigate('/configuracoes/empresa'),
          },
        ]
      : []),
    { label: 'Sair', icon: <LogOut />, danger: true, disabled: isSigningOut, onSelect: signOut },
  ];

  return (
    <Dropdown
      label='Menu do usuário'
      items={items}
      header={
        <div className='min-w-0'>
          <p className='truncate text-[13px] font-semibold text-fg'>{user.name}</p>
          <p className='truncate text-xs text-fg-muted'>{user.email}</p>
          <p className='mt-1 truncate text-xs text-fg-muted'>{subtitle}</p>
        </div>
      }
      trigger={(props) => (
        <button
          {...props}
          type='button'
          aria-label={`Menu do usuário: ${user.name}`}
          className='flex min-h-11 min-w-0 items-center gap-3 rounded-full py-1 pr-2 pl-1 text-left transition-colors outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-focus md:pl-3'
        >
          <span className='hidden min-w-0 text-right md:block'>
            <span className='block truncate text-[13px] font-semibold text-fg'>{user.name}</span>
            <span className='block truncate text-xs text-fg-muted'>{subtitle}</span>
          </span>
          {isSigningOut ? (
            <Spinner className='size-8 p-2' />
          ) : (
            <Avatar name={user.name} size='sm' />
          )}
          <ChevronDown aria-hidden className='size-4 shrink-0 text-white/60' />
        </button>
      )}
    />
  );
}
