import { Upload } from 'lucide-react';
import { useId, useRef, useState, type DragEvent } from 'react';

import { cn } from '../../lib/cn';

import { Button } from './button';

export interface FileDropzoneProps {
  /**
   * Tipos MIME (ex.: `'image/png'`) ou extensões (ex.: `'.csv'`) aceitos. Extensão serve para tipos
   * que o navegador nem sempre informa (CSV no Windows chega sem MIME ou como Excel).
   */
  accept: string[];
  maxSizeBytes: number;
  onFileAccepted: (file: File) => void;
  /** Texto da dica (tipos e tamanho em linguagem natural). */
  hint: string;
  /** Erro vindo de fora (ex.: 415 do backend). */
  error?: string;
  disabled?: boolean;
  className?: string;
}

function isAccepted(file: File, accept: string[]): boolean {
  const name = file.name.toLowerCase();
  return accept.some((rule) =>
    rule.startsWith('.') ? name.endsWith(rule.toLowerCase()) : rule === file.type,
  );
}

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
    : `${Math.ceil(bytes / 1024)} KB`;
}

/**
 * Seleção por botão (teclado) ou arrastar e soltar, com validação de tipo/tamanho no cliente.
 * A validação real (magic bytes) é do backend (§18.2).
 */
export function FileDropzone({
  accept,
  maxSizeBytes,
  onFileAccepted,
  hint,
  error,
  disabled = false,
  className,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const message = error ?? localError;

  function handleFile(file: File | undefined) {
    if (!file) return;
    if (!isAccepted(file, accept)) {
      setLocalError('Tipo de arquivo não suportado.');
      return;
    }
    if (file.size > maxSizeBytes) {
      setLocalError(`O arquivo excede o tamanho máximo de ${formatSize(maxSizeBytes)}.`);
      return;
    }
    setLocalError(null);
    onFileAccepted(file);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (!disabled) handleFile(event.dataTransfer.files[0]);
  }

  return (
    <div className={className}>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-col items-center rounded-2xl border border-dashed px-6 py-8 text-center transition-colors duration-300',
          dragging
            ? 'border-brand-400/60 bg-brand-400/[0.055]'
            : 'border-white/15 bg-white/[0.02] hover:border-white/25',
          message && 'border-danger/50',
          disabled && 'opacity-50',
        )}
      >
        <span
          aria-hidden
          className='flex size-10 items-center justify-center rounded-xl bg-brand-400/10 text-brand-400 ring-1 ring-brand-400/20'
        >
          <Upload className='size-[18px]' />
        </span>
        <p className='mt-4 text-sm text-white/80'>Arraste um arquivo para cá ou</p>
        <Button
          variant='secondary'
          size='sm'
          className='mt-3'
          disabled={disabled}
          aria-describedby={hintId}
          onClick={() => inputRef.current?.click()}
        >
          Escolher arquivo
        </Button>
        <p id={hintId} className='mt-3 text-xs text-fg-muted'>
          {hint}
        </p>
        <input
          ref={inputRef}
          type='file'
          accept={accept.join(',')}
          tabIndex={-1}
          aria-hidden
          className='sr-only'
          onChange={(event) => {
            handleFile(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>
      {message && (
        <p role='alert' className='mt-2 text-xs font-medium text-danger'>
          {message}
        </p>
      )}
    </div>
  );
}
