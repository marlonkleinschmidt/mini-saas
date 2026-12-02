import { cn } from '../../lib/cn';

// Elementos decorativos do DS (§8 "Motion"): glow radial teal com `pulse-glow` e orbs com
// `orb-breathe`. Sempre `aria-hidden`; as animações caem com prefers-reduced-motion (globals.css).
// Exceção da §22.4: cores fixas do DS nos dois temas, com opacidade menor no claro (o `glow` anima
// a opacidade em `pulse-glow`, então no claro reduz o alfa do próprio gradiente).
const variants = {
  glow: 'animate-pulse-glow bg-[radial-gradient(circle,rgba(0,191,171,0.22),transparent_62%)] blur-2xl light:bg-[radial-gradient(circle,rgba(0,191,171,0.12),transparent_62%)]',
  teal: 'animate-orb-breathe bg-gradient-to-br from-[#1F5F5B] via-[#2A8A7F] to-[#4FB8A3] opacity-40 blur-3xl light:opacity-20',
  brand:
    'animate-orb-breathe bg-gradient-to-br from-brand-300 to-brand-500 opacity-30 blur-3xl light:opacity-15',
} as const;

export interface GlowOrbProps {
  variant?: keyof typeof variants;
  /** Posição e tamanho (ex.: `-top-24 -left-16 size-72`). */
  className?: string;
}

export function GlowOrb({ variant = 'glow', className }: GlowOrbProps) {
  return (
    <div
      aria-hidden
      className={cn('pointer-events-none absolute rounded-full', variants[variant], className)}
    />
  );
}
