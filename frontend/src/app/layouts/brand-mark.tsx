import { Link } from 'react-router';

import { cn } from '../../lib/cn';

export const APP_NAME = import.meta.env.VITE_APP_NAME ?? 'Mini SaaS';

// Glifo `sports_and_outdoors` do Material Symbols Outlined (Apache 2.0), embutido como SVG local:
// carregar a fonte do Google Fonts exigiria liberar fonts.googleapis.com/gstatic.com no CSP (§26.7)
// e uma requisição externa por página. Mesmo glifo do favicon (public/favicon.svg).
const ICON_PATH =
  'm414-168 12-56q3-13 12.5-21.5T462-256l124-10q13-2 24 5t16 19l16 38q39-23 70-55.5t52-72.5l-12-6q-11-8-16-19.5t-2-24.5l28-122q3-12 12.5-20t21.5-10q-5-25-12.5-48.5T764-628q-9 5-19.5 4.5T726-630l-106-64q-11-7-16-19t-2-25l8-34q-31-14-63.5-21t-66.5-7q-14 0-29 1.5t-29 4.5l30 68q5 12 2.5 25T442-680l-94 82q-10 9-23.5 10t-24.5-6l-92-56q-23 38-35.5 81.5T160-480q0 16 4 52l88-8q14-2 25.5 4.5T294-412l48 114q5 12 2.5 25T332-252l-38 32q27 20 57.5 33t62.5 19Zm72-172q-13 2-24-5t-16-19l-54-124q-5-12-1.5-25t13.5-21l102-86q9-9 22-10t24 6l112 66q11 7 17 19t3 25l-32 130q-3 13-12 21.5T618-352l-132 12Zm-6 260q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Z';

/** Logo do header do DS (§3.2): tile brand-400 + nome em negrito. */
export function BrandMark({ to = '/', className }: { to?: string; className?: string }) {
  return (
    <Link
      to={to}
      className={cn(
        'flex h-8 shrink-0 items-center gap-2.5 rounded-full text-[17px] font-bold tracking-[-0.015em] text-fg transition-opacity hover:opacity-80',
        className,
      )}
    >
      {/* Exceção da §22.4: o tile da marca é fixo (brand-400 + night-950) nos dois temas, como o favicon. */}
      <span
        aria-hidden
        className='flex size-7 items-center justify-center rounded-xl bg-brand-400 text-night-950'
      >
        <svg viewBox='0 -960 960 960' className='size-5' fill='currentColor' focusable='false'>
          <path d={ICON_PATH} />
        </svg>
      </span>
      {APP_NAME}
    </Link>
  );
}
