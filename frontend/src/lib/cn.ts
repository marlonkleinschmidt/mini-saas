import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// O tema zera as escalas padrão do Tailwind (globals.css); o tailwind-merge precisa conhecer as
// escalas próprias do DS para resolver conflitos (ex.: `text-xs` × `text-fg-muted`).
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['xs', 'sm', 'base', 'lg', '4xl'],
      shadow: [
        'float',
        'pill',
        'card',
        'panel',
        'glow',
        'card-hover',
        'avatar',
        'primary-rest',
        'primary',
        'primary-sm',
        'halo',
        'halo-muted',
      ],
      radius: ['xl', '2xl', '3xl'],
      blur: ['sm', 'md', 'xl', '2xl', '3xl'],
      ease: ['out', 'in-out', 'expressive', 'card'],
    },
  },
});

/** Compõe classes condicionais e resolve conflitos do Tailwind (a última vence). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
