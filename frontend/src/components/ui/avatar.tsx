import { cn } from '../../lib/cn';

// O DS não tem avatar; usa o tile de ícone (brand-400/10 + ring brand-400/20) com as iniciais.
const sizes = {
  sm: 'size-8 text-[11px]',
  md: 'size-10 text-[13px]',
  lg: 'size-12 text-sm',
} as const;

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '?';
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

export interface AvatarProps {
  name: string;
  size?: keyof typeof sizes;
  className?: string;
}

/** Decorativo: o nome deve estar visível ao lado (ou no rótulo do botão que o contém). */
export function Avatar({ name, size = 'md', className }: AvatarProps) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-brand-400/10 font-semibold text-brand-300 ring-1 ring-brand-400/20 select-none',
        sizes[size],
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
