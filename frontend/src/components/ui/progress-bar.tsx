import { cn } from '../../lib/cn';

export interface ProgressBarProps {
  /** 0–100. */
  value: number;
  label: string;
  /** Mostra a porcentagem ao lado. */
  showValue?: boolean;
  className?: string;
}

/** Trilho white/10 com preenchimento brand-400 (mesmo padrão do slider de faixa do DS). */
export function ProgressBar({ value, label, showValue = false, className }: ProgressBarProps) {
  const percent = Math.round(Math.min(100, Math.max(0, value)));
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <div
        role='progressbar'
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className='h-1.5 flex-1 overflow-hidden rounded-full bg-white/10'
      >
        <div
          className='h-full rounded-full bg-gradient-to-r from-brand-300 to-brand-400 transition-[width] duration-500 ease-card'
          style={{ width: `${percent}%` }}
        />
      </div>
      {showValue && (
        <span className='w-10 shrink-0 text-right text-xs text-fg-muted tabular-nums'>
          {percent}%
        </span>
      )}
    </div>
  );
}
