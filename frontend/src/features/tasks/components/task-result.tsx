import { useMutation } from '@tanstack/react-query';
import { Copy, Download } from 'lucide-react';

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  Markdown,
  toast,
  type TableColumn,
} from '../../../components/ui';
import { errorMessage } from '../../../lib/form';
import { formatNumber } from '../../../lib/format';
import { getSignedUrl } from '../api/tasks';

import type { ImportRowErrorDTO, ImportStatsDTO, TaskDTO } from '@mini-saas/shared';

/** §20.1 — "Baixar PDF": URL assinada com `disposition=attachment` (mesma origem, com cookie). */
function PdfResult({ mediaFileId }: { mediaFileId: string }) {
  const download = useMutation({
    mutationFn: () => getSignedUrl(mediaFileId, 'attachment'),
    onSuccess: ({ url }) => window.location.assign(url),
    onError: (error) => toast.error('Não foi possível baixar o PDF', errorMessage(error)),
  });
  return (
    <Card>
      <CardHeader className='flex-col gap-1'>
        <CardTitle>Relatório pronto</CardTitle>
        <CardDescription>
          PDF com capa, sumário por categoria e tabela de produtos. A planilha com os mesmos dados
          vem anexada ao PDF (produtos.csv).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button loading={download.isPending} onClick={() => download.mutate()}>
          {download.isPending ? null : <Download className='size-4' />}
          Baixar PDF
        </Button>
      </CardContent>
    </Card>
  );
}

/** §17.5 — resumo executivo (Markdown sem HTML) com botão copiar. */
function SummaryResult({ summary }: { summary: string }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(summary);
      toast.success('Resumo copiado');
    } catch {
      toast.error('Não foi possível copiar', 'Selecione o texto e copie manualmente.');
    }
  }
  return (
    <Card>
      <CardHeader>
        <div className='min-w-0'>
          <CardTitle>Resumo do catálogo</CardTitle>
          <CardDescription>Gerado por IA a partir dos dados do catálogo.</CardDescription>
        </div>
        <Button variant='secondary' size='sm' onClick={() => void copy()}>
          <Copy className='size-4' />
          Copiar
        </Button>
      </CardHeader>
      <CardContent className='text-[15px] leading-relaxed text-white/85'>
        <Markdown content={summary} />
      </CardContent>
    </Card>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'danger' }) {
  return (
    <div className='rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-3'>
      <p className='text-[11px] font-semibold tracking-[0.22em] text-white/60 uppercase'>{label}</p>
      <p
        className={
          tone === 'danger' && value > 0
            ? 'mt-1 text-2xl font-bold text-danger tabular-nums'
            : 'mt-1 text-2xl font-bold text-fg tabular-nums'
        }
      >
        {formatNumber(value)}
      </p>
    </div>
  );
}

const ERROR_COLUMNS: TableColumn<ImportRowErrorDTO>[] = [
  {
    key: 'line',
    header: 'Linha',
    className: 'w-24 tabular-nums',
    cell: (row) => formatNumber(row.line),
  },
  { key: 'message', header: 'Erro', cell: (row) => row.message },
];

/** §20.2 — estatísticas e tabela de erros por linha (até 100 detalhadas). */
function ImportResult({ stats }: { stats: ImportStatsDTO }) {
  return (
    <Card>
      <CardHeader className='flex-col gap-1'>
        <CardTitle>Resultado da importação</CardTitle>
        <CardDescription>
          {stats.failed === 0
            ? 'Todas as linhas foram importadas.'
            : 'As linhas com erro não foram importadas: corrija-as e envie o arquivo de novo (linhas com SKU são atualizadas, sem duplicar).'}
        </CardDescription>
      </CardHeader>
      <CardContent className='grid gap-6'>
        <div className='grid grid-cols-2 gap-3 md:grid-cols-4'>
          <Stat label='Linhas' value={stats.total} />
          <Stat label='Criados' value={stats.created} />
          <Stat label='Atualizados' value={stats.updated} />
          <Stat label='Com erro' value={stats.failed} tone='danger' />
        </div>
        {stats.errors.length > 0 && (
          <div className='grid gap-3'>
            <h3 className='text-sm font-semibold text-fg'>Linhas com erro</h3>
            <DataTable
              caption='Linhas com erro na importação'
              columns={ERROR_COLUMNS}
              rows={stats.errors}
              rowKey={(row) => `${row.line}:${row.message}`}
            />
            {stats.failed > stats.errors.length && (
              <p className='text-xs text-fg-muted'>
                Mostrando as primeiras {formatNumber(stats.errors.length)} de{' '}
                {formatNumber(stats.failed)} linhas com erro.
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** §21.3 — resultado de cada tipo de tarefa concluída. */
export function TaskResult({ task }: { task: TaskDTO }) {
  if (task.status !== 'completed' || !task.result) return null;
  const { result } = task;
  if (task.type === 'report.products_pdf' && result.mediaFileId) {
    return <PdfResult mediaFileId={result.mediaFileId} />;
  }
  if (task.type === 'ai.catalog_summary' && result.summary) {
    return <SummaryResult summary={result.summary} />;
  }
  if (task.type === 'import.products_csv' && result.stats) {
    return <ImportResult stats={result.stats} />;
  }
  return null;
}
