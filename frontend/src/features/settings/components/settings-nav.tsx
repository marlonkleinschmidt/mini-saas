import { NavLink } from 'react-router';

import { cn } from '../../../lib/cn';

const LINKS = [
  { to: '/configuracoes/perfil', label: 'Perfil' },
  { to: '/configuracoes/empresa', label: 'Empresa' },
];

/** Navegação entre as telas de configurações (mesmo visual das abas segmentadas do DS). */
export function SettingsNav() {
  return (
    <nav
      aria-label='Configurações'
      className='flex items-center gap-1 overflow-x-auto border-b border-ink/[0.07] pb-2.5'
    >
      {LINKS.map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            cn(
              'inline-flex min-h-9 items-center rounded-full px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap transition-all duration-300 outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg pointer-coarse:min-h-11',
              isActive
                ? 'bg-brand-400 text-primary-foreground'
                : 'text-ink/60 hover:bg-ink/5 hover:text-ink/85',
            )
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
