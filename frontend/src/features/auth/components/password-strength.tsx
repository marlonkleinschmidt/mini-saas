import { cn } from '../../../lib/cn';

// Indicador de força do cadastro (§21.3). Só orienta: a regra real é o `passwordSchema` (8+
// caracteres, letra e número). Cores de estado do D-22 (danger → warning → brand).
const LEVELS = [
  { label: 'Muito fraca', bar: 'bg-danger', text: 'text-danger' },
  { label: 'Fraca', bar: 'bg-danger', text: 'text-danger' },
  { label: 'Média', bar: 'bg-warning', text: 'text-warning' },
  { label: 'Boa', bar: 'bg-brand-300', text: 'text-brand-300' },
  { label: 'Forte', bar: 'bg-brand-400', text: 'text-brand-300' },
] as const;

function score(password: string): number {
  if (password.length < 8) return password.length === 0 ? 0 : 1;
  let points = 1;
  if (password.length >= 12) points++;
  if (/\p{Lu}/u.test(password) && /\p{Ll}/u.test(password)) points++;
  if (/\d/.test(password) && /[^\p{L}\d]/u.test(password)) points++;
  return Math.min(points, 4);
}

export function PasswordStrength({ password, id }: { password: string; id?: string }) {
  const level = score(password);
  const current = LEVELS[level] ?? LEVELS[0];
  return (
    <div id={id} className='grid gap-1.5'>
      <div aria-hidden className='grid grid-cols-4 gap-1.5'>
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={cn(
              'h-1 rounded-full transition-colors duration-300',
              level >= step ? current.bar : 'bg-white/10',
            )}
          />
        ))}
      </div>
      <p className='text-xs text-fg-muted' aria-live='polite'>
        {password ? (
          <>
            Força da senha: <span className={cn('font-medium', current.text)}>{current.label}</span>
          </>
        ) : (
          'Use ao menos 8 caracteres, com letras e números.'
        )}
      </p>
    </div>
  );
}
