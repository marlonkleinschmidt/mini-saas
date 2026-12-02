import { Menu, X } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';

import { BrandMark } from '../../../app/layouts/brand-mark';
import { ThemeMenu } from '../../../app/layouts/theme-menu';
import { buttonVariants, IconButton, useDismiss } from '../../../components/ui';
import { cn } from '../../../lib/cn';
import { NAV_LINKS } from '../content';

const DESKTOP = '(min-width: 1024px)';

/**
 * §21.5 — cabeçalho fixo em pílula (padrão "Header" do DS). < 1024 px os links e os CTAs vão para
 * o painel do DS abaixo da pílula: fecha com `Esc`, clique fora, clique num link e ao passar de
 * 1024 px, devolvendo o foco ao botão.
 */
export function LandingHeader() {
  const [open, setOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, headerRef, triggerRef);

  useEffect(() => {
    if (!open) return;
    const query = window.matchMedia(DESKTOP);
    const onChange = () => {
      if (query.matches) setOpen(false);
    };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, [open]);

  function closeFromLink() {
    setOpen(false);
    // Depois da navegação para a âncora (que tira o foco do link, agora `inert`).
    requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
  }

  return (
    <header ref={headerRef} className='fixed inset-x-0 top-0 z-50 px-4 pt-4 sm:px-6 sm:pt-5'>
      <nav
        aria-label='Principal'
        className='relative mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 rounded-full border border-line bg-surface/80 pr-2 pl-4 shadow-pill backdrop-blur-xl sm:pl-5'
      >
        <BrandMark />
        <ul className='hidden items-center gap-1 lg:flex'>
          {NAV_LINKS.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                className='rounded-full px-3 py-2 text-[13px] font-medium whitespace-nowrap text-fg-muted transition-colors hover:bg-ink/5 hover:text-fg'
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>
        <div className='flex items-center gap-1.5'>
          <ThemeMenu />
          {/* < 360 px não cabe na pílula: "Entrar" fica só no menu. */}
          <Link
            to='/entrar'
            className={buttonVariants({
              variant: 'ghost',
              size: 'sm',
              className: 'hidden min-[360px]:inline-flex',
            })}
          >
            Entrar
          </Link>
          <Link
            to='/cadastro'
            className={buttonVariants({ size: 'sm', className: 'hidden sm:inline-flex' })}
          >
            Criar conta
          </Link>
          <IconButton
            ref={triggerRef}
            label={open ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((value) => !value)}
            className='lg:hidden'
          >
            {open ? <X /> : <Menu />}
          </IconButton>
        </div>
      </nav>

      <div
        id={panelId}
        inert={!open}
        className={cn(
          'mx-auto mt-2 max-w-6xl overflow-hidden rounded-3xl border bg-surface/95 shadow-panel backdrop-blur-xl transition-all duration-400 lg:hidden',
          open
            ? 'max-h-[32rem] border-line opacity-100'
            : 'pointer-events-none max-h-0 border-transparent opacity-0',
        )}
      >
        <ul className='flex flex-col p-3'>
          {NAV_LINKS.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                onClick={closeFromLink}
                className='block rounded-2xl px-4 py-3 text-[15px] font-medium text-ink/75 transition-colors hover:bg-ink/5 hover:text-fg'
              >
                {link.label}
              </a>
            </li>
          ))}
          <li className='mt-2 grid gap-2 border-t border-line px-1 pt-3'>
            <Link to='/cadastro' className={buttonVariants({ className: 'w-full' })}>
              Criar conta
            </Link>
            <Link
              to='/entrar'
              className={buttonVariants({ variant: 'secondary', className: 'w-full' })}
            >
              Entrar
            </Link>
          </li>
        </ul>
      </div>
    </header>
  );
}
