import { Link } from 'react-router';

import { APP_NAME, BrandMark } from '../../../app/layouts/brand-mark';
import { NAV_LINKS } from '../content';

const linkClass =
  'inline-flex min-h-11 items-center rounded-full text-[13.5px] text-fg-muted transition-colors hover:text-fg sm:min-h-0';

/** §21.5 — rodapé: marca, âncoras, "Entrar", "Criar conta" e copyright (sem páginas inexistentes). */
export function LandingFooter() {
  return (
    <footer className='relative overflow-hidden border-t border-ink/[0.06] pt-14 pb-10'>
      <div className='mx-auto grid w-full max-w-6xl gap-8 px-5 sm:px-8'>
        <div className='flex flex-col gap-6 md:flex-row md:items-center md:justify-between'>
          <BrandMark />
          <nav aria-label='Rodapé'>
            <ul className='flex flex-wrap gap-x-6 gap-y-1'>
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className={linkClass}>
                    {link.label}
                  </a>
                </li>
              ))}
              <li>
                <Link to='/entrar' className={linkClass}>
                  Entrar
                </Link>
              </li>
              <li>
                <Link to='/cadastro' className={linkClass}>
                  Criar conta
                </Link>
              </li>
            </ul>
          </nav>
        </div>
        <p className='border-t border-ink/[0.06] pt-7 text-[12.5px] text-fg-muted'>
          © {new Date().getFullYear()} {APP_NAME}
        </p>
      </div>
    </footer>
  );
}
