import { PRODUCT_IMPORT_MAX_ROWS } from '@mini-saas/shared';
import { ArrowLeft, Download, FileSpreadsheet } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';

import {
  Alert,
  Button,
  buttonVariants,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FileDropzone,
  PageHeader,
  ProgressBar,
  toast,
} from '../../../components/ui';
import { errorMessage } from '../../../lib/form';
import { formatNumber } from '../../../lib/format';
import { useStartTask } from '../../tasks/hooks/use-tasks';
import { downloadImportTemplate, importProducts } from '../api/products';
import { PRODUCT_IMPORT_MAX_BYTES } from '../labels';

import type { TaskDTO } from '@mini-saas/shared';

// §20.2 — colunas aceitas (cabeçalho obrigatório; name, price e category são obrigatórias).
const COLUMNS = [
  { name: 'name', description: 'Nome do produto (obrigatório, 2 a 160 caracteres).' },
  { name: 'description', description: 'Descrição (opcional, até 5000 caracteres).' },
  { name: 'price', description: 'Preço em reais (obrigatório): 1234,56 ou 1234.56.' },
  { name: 'category', description: 'Categoria (obrigatória, 2 a 80 caracteres).' },
  { name: 'sku', description: 'Código único (opcional). Se já existir, o produto é atualizado.' },
  { name: 'stock', description: 'Estoque (opcional, número inteiro).' },
  { name: 'status', description: 'active/ativo ou archived/arquivado (padrão: active).' },
  { name: 'imageUrl', description: 'URL https da imagem (opcional).' },
];

const ACCEPT = ['.csv', 'text/csv', 'application/vnd.ms-excel'];

/** §21.1 / §21.3 — /produtos/importar: modelo, regras do formato e envio do CSV (owner/admin). */
export function ProductImportPage() {
  const [progress, setProgress] = useState(0);
  const [started, setStarted] = useState<TaskDTO | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const upload = useStartTask(
    ({ file, signal }: { file: File; signal: AbortSignal }) =>
      importProducts(file, setProgress, signal),
    // Erro aparece no próprio dropzone (cancelamento não é erro).
    { title: 'Importação iniciada.' },
  );
  useEffect(() => () => abortRef.current?.abort(), []);

  function send(file: File) {
    const controller = new AbortController();
    abortRef.current = controller;
    setProgress(0);
    setStarted(null);
    setCancelled(false);
    upload.mutate(
      { file, signal: controller.signal },
      {
        onSuccess: setStarted,
        onSettled: () => {
          abortRef.current = null;
        },
      },
    );
  }

  async function downloadTemplate() {
    setDownloading(true);
    try {
      await downloadImportTemplate();
    } catch (error) {
      toast.error('Não foi possível baixar o modelo', errorMessage(error));
    } finally {
      setDownloading(false);
    }
  }

  const uploadError = upload.isError && !cancelled ? errorMessage(upload.error) : undefined;

  return (
    <div className='grid gap-8'>
      <PageHeader
        eyebrow='Catálogo'
        title='Importar produtos'
        description='Cadastre ou atualize vários produtos de uma vez a partir de uma planilha CSV.'
        actions={
          <Link to='/produtos' className={buttonVariants({ variant: 'secondary' })}>
            <ArrowLeft className='size-4' />
            Voltar para produtos
          </Link>
        }
      />

      <div className='grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]'>
        <Card>
          <CardHeader className='flex-col gap-1'>
            <CardTitle>Enviar arquivo</CardTitle>
            <CardDescription>
              O arquivo é processado em segundo plano: você pode continuar usando o sistema e será
              notificado ao final, com as linhas que tiverem erro.
            </CardDescription>
          </CardHeader>
          <CardContent className='grid gap-4'>
            {upload.isPending ? (
              <div className='grid gap-4 rounded-2xl border border-white/10 bg-white/[0.02] p-4'>
                <ProgressBar value={progress} label='Enviando arquivo' showValue />
                <Button
                  variant='secondary'
                  size='sm'
                  onClick={() => {
                    setCancelled(true);
                    abortRef.current?.abort();
                  }}
                >
                  Cancelar envio
                </Button>
              </div>
            ) : (
              <FileDropzone
                accept={ACCEPT}
                maxSizeBytes={PRODUCT_IMPORT_MAX_BYTES}
                onFileAccepted={send}
                hint={`Arquivo .csv em UTF-8 até 10 MB e ${formatNumber(PRODUCT_IMPORT_MAX_ROWS)} linhas.`}
                error={uploadError}
              />
            )}
            {started && (
              <Alert variant='success' title='Importação em processamento'>
                <p>Você será notificado quando terminar.</p>
                <Link
                  to={`/tarefas/${started.id}`}
                  className='mt-1 inline-block font-semibold text-brand-300 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-focus'
                >
                  Acompanhar a importação
                </Link>
              </Alert>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className='flex-col gap-1'>
            <CardTitle>Formato do arquivo</CardTitle>
            <CardDescription>
              Primeira linha com o cabeçalho; separador vírgula ou ponto e vírgula. Linhas com SKU
              existente atualizam o produto; as demais são criadas.
            </CardDescription>
          </CardHeader>
          <CardContent className='grid gap-5'>
            <dl className='grid gap-3'>
              {COLUMNS.map((column) => (
                <div key={column.name} className='grid gap-0.5 sm:grid-cols-[7rem_1fr] sm:gap-3'>
                  <dt>
                    <code className='rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[13px] text-brand-200'>
                      {column.name}
                    </code>
                  </dt>
                  <dd className='text-sm text-fg-muted'>{column.description}</dd>
                </div>
              ))}
            </dl>
            <Button
              variant='secondary'
              className='justify-self-start'
              loading={downloading}
              onClick={() => void downloadTemplate()}
            >
              {downloading ? null : <Download className='size-4' />}
              Baixar modelo
            </Button>
            <p className='flex items-start gap-2 text-xs text-fg-muted'>
              <FileSpreadsheet aria-hidden className='mt-0.5 size-4 shrink-0' />
              No Excel, salve como “CSV UTF-8 (delimitado por vírgulas)”.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
