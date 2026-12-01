import { ImageOff, Package } from 'lucide-react';
import { useState } from 'react';

import { cn } from '../../../lib/cn';

import type { ProductImageDTO } from '@mini-saas/shared';

interface ProductImageProps {
  image: ProductImageDTO | null;
  /** Texto alternativo (nome do produto). */
  alt: string;
  className?: string;
}

/** Imagem do produto com fallback (sem imagem ou URL que falhou ao carregar). */
export function ProductImage({ image, alt, className }: ProductImageProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const failed = image !== null && failedUrl === image.url;

  if (!image || failed) {
    return (
      <div
        role='img'
        aria-label={failed ? `Imagem indisponível: ${alt}` : `Sem imagem: ${alt}`}
        className={cn(
          'flex items-center justify-center overflow-hidden rounded-xl bg-white/[0.04] text-white/40 ring-1 ring-white/[0.06]',
          className,
        )}
      >
        {failed ? (
          <ImageOff className='size-1/3 max-w-8' />
        ) : (
          <Package className='size-1/3 max-w-8' />
        )}
      </div>
    );
  }

  return (
    <img
      src={image.url}
      alt={alt}
      loading='lazy'
      decoding='async'
      // Imagem externa: não envia a URL do app como referer.
      referrerPolicy='no-referrer'
      onError={() => setFailedUrl(image.url)}
      className={cn(
        'overflow-hidden rounded-xl bg-white/[0.04] object-cover ring-1 ring-white/[0.06]',
        className,
      )}
    />
  );
}
