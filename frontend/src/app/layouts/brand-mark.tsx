import { Sparkles } from 'lucide-react';
import { Link } from 'react-router';

import { cn } from '../../lib/cn';

export const APP_NAME = import.meta.env.VITE_APP_NAME ?? 'Mini SaaS';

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
      <span
        aria-hidden
        className='flex size-7 items-center justify-center rounded-xl bg-brand-400 text-night-950'
      >
        <Sparkles className='size-4' />
      </span>
      {APP_NAME}
    </Link>
  );
}
