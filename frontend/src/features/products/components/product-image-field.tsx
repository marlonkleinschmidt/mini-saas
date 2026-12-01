import { PRODUCT_IMAGE_MIME_TYPES } from '@mini-saas/shared';
import { useMutation } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';

import { Button, FileDropzone, ProgressBar, Tabs } from '../../../components/ui';
import { errorMessage } from '../../../lib/form';
import { uploadProductImage } from '../api/products';
import { PRODUCT_IMAGE_MAX_BYTES } from '../labels';

import { ProductImage } from './product-image';

export type ImageTab = 'upload' | 'url';

/** Estado da imagem fora do RHF: o upload acontece antes de salvar o produto (D-07). */
export interface ImageState {
  tab: ImageTab;
  /** Arquivo enviado nesta edição (vira `imageFileId`). */
  uploaded: { fileId: string; previewUrl: string } | null;
  /** Edição: a imagem enviada que o produto já tem continua (nenhum campo de imagem é enviado). */
  keepCurrentUpload: boolean;
}

interface ProductImageFieldProps {
  state: ImageState;
  setState: Dispatch<SetStateAction<ImageState>>;
  /** URL assinada da imagem enviada atual (edição). */
  currentUploadUrl: string | null;
  productName: string;
  onUploadingChange: (uploading: boolean) => void;
  /** Campo de URL externa (controlado pelo formulário). */
  urlField: ReactNode;
}

const TYPES_HINT = 'JPEG, PNG ou WebP até 5 MB.';

/** §21.3 — imagem por upload (dropzone, preview e progresso) ou URL externa (abas). */
export function ProductImageField({
  state,
  setState,
  currentUploadUrl,
  productName,
  onUploadingChange,
  urlField,
}: ProductImageFieldProps) {
  const [progress, setProgress] = useState(0);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const upload = useMutation({
    mutationFn: ({ file, signal }: { file: File; signal: AbortSignal }) =>
      uploadProductImage(file, setProgress, signal),
  });

  // Libera as URLs locais de preview que saíram de uso.
  const previewUrl = state.uploaded?.previewUrl;
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);
  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  function startUpload(file: File) {
    const localPreview = URL.createObjectURL(file);
    const controller = new AbortController();
    abortRef.current = controller;
    setProgress(0);
    setPendingPreview(localPreview);
    onUploadingChange(true);
    upload.mutate(
      { file, signal: controller.signal },
      {
        onSuccess: (media) => {
          setState((current) => ({
            ...current,
            uploaded: { fileId: media.id, previewUrl: localPreview },
            keepCurrentUpload: false,
          }));
        },
        onError: () => {
          URL.revokeObjectURL(localPreview);
          // Cancelado pelo usuário: não é erro para mostrar.
          if (controller.signal.aborted) upload.reset();
        },
        onSettled: () => {
          setPendingPreview(null);
          onUploadingChange(false);
          abortRef.current = null;
        },
      },
    );
  }

  const shownUpload = state.uploaded
    ? state.uploaded.previewUrl
    : state.keepCurrentUpload
      ? currentUploadUrl
      : null;
  const uploadError = upload.isError ? errorMessage(upload.error) : undefined;

  const uploadTab = upload.isPending ? (
    <div className='grid gap-4 rounded-2xl border border-white/10 bg-white/[0.02] p-4'>
      {pendingPreview && (
        <img
          src={pendingPreview}
          alt=''
          className='aspect-square w-full max-w-60 justify-self-center rounded-xl object-cover opacity-60'
        />
      )}
      <ProgressBar value={progress} label='Enviando imagem' showValue />
      <Button variant='secondary' size='sm' onClick={() => abortRef.current?.abort()}>
        Cancelar envio
      </Button>
    </div>
  ) : shownUpload ? (
    <div className='grid gap-4'>
      <ProductImage
        image={{ url: shownUpload, source: 'upload' }}
        alt={productName || 'Imagem do produto'}
        className='aspect-square w-full max-w-60 justify-self-center'
      />
      <FileDropzone
        accept={[...PRODUCT_IMAGE_MIME_TYPES]}
        maxSizeBytes={PRODUCT_IMAGE_MAX_BYTES}
        onFileAccepted={startUpload}
        hint={`Trocar imagem: ${TYPES_HINT}`}
        error={uploadError}
      />
      <Button
        variant='ghost'
        size='sm'
        onClick={() =>
          setState((current) => ({ ...current, uploaded: null, keepCurrentUpload: false }))
        }
      >
        <Trash2 className='size-4' />
        Remover imagem
      </Button>
    </div>
  ) : (
    <FileDropzone
      accept={[...PRODUCT_IMAGE_MIME_TYPES]}
      maxSizeBytes={PRODUCT_IMAGE_MAX_BYTES}
      onFileAccepted={startUpload}
      hint={TYPES_HINT}
      error={uploadError}
    />
  );

  return (
    <Tabs<ImageTab>
      label='Origem da imagem'
      value={state.tab}
      onValueChange={(tab) => setState((current) => ({ ...current, tab }))}
      items={[
        { value: 'upload', label: 'Enviar arquivo', content: uploadTab },
        { value: 'url', label: 'URL externa', content: urlField },
      ]}
    />
  );
}
