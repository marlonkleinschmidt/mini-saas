// §20.1 — processador `report.products-pdf` (fila `reports`, somente no worker). Lê os produtos em
// cursor uma única vez, gravando em arquivos temporários as linhas (NDJSON, para a tabela) e o CSV do
// anexo enquanto calcula o sumário por categoria: sumário, tabela e anexo saem do mesmo retrato dos
// dados e nada é carregado inteiro em memória. Progresso: 10% consulta, 70% geração, 90% pós-
// processamento. Idempotência: uma nova tentativa reaproveita o PDF já salvo (`result.mediaFileId`).
import { randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream, type WriteStream } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { finished } from 'node:stream/promises';

import { productsPdfJobSchema, type ProductsPdfReportInput } from '@mini-saas/shared';

import { createProcessor } from '../../../base/jobs/create-processor.js';
import { logger } from '../../../core/logger.js';
import { mediaService } from '../../media/service.js';
import { ensureTmpDir, removeFile } from '../../media/storage.js';
import { productsService, type ReportProduct } from '../../products/service.js';
import { tenantsService } from '../../tenants/service.js';
import { renderCatalogDocument, type CategorySummary } from '../pdf/catalog-document.js';
import { finalizeCatalogPdf } from '../pdf/finalize.js';
import { fileTimestamp, STATUS_LABELS } from '../pdf/format.js';

const CSV_HEADER = 'nome;categoria;sku;preco;estoque;status';

/** Célula do CSV (`;`, Excel pt-BR): aspas quando preciso e sem fórmulas (CSV injection). */
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[;"\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function csvLine(product: ReportProduct): string {
  const price = (product.priceCents / 100).toFixed(2).replace('.', ',');
  return [
    product.name,
    product.category,
    product.sku ?? '',
    price,
    product.stock === null ? '' : String(product.stock),
    STATUS_LABELS[product.status],
  ]
    .map(csvCell)
    .join(';');
}

/** Escrita com backpressure. */
async function writeLine(stream: WriteStream, line: string): Promise<void> {
  if (!stream.write(`${line}\n`)) {
    await new Promise<void>((resolve, reject) => {
      stream.once('drain', resolve);
      stream.once('error', reject);
    });
  }
}

export function describeFilters(filters: ProductsPdfReportInput): string[] {
  return [
    ...(filters.category ? [`Categoria: ${filters.category}`] : []),
    ...(filters.status ? [`Status: ${filters.status === 'active' ? 'ativos' : 'arquivados'}`] : []),
    ...(filters.q ? [`Busca: "${filters.q}"`] : []),
  ];
}

interface Collected {
  total: number;
  categories: CategorySummary[];
}

/** Passada única no banco: linhas (NDJSON), CSV do anexo e sumário por categoria. */
async function collectRows(
  filters: ProductsPdfReportInput,
  rowsPath: string,
  csvPath: string,
): Promise<Collected> {
  const categories = new Map<string, CategorySummary>();
  let total = 0;
  const rowsOut = createWriteStream(rowsPath, { mode: 0o640 });
  const csvOut = createWriteStream(csvPath, { mode: 0o640 });
  try {
    await writeLine(csvOut, `${String.fromCharCode(0xfeff)}${CSV_HEADER}`);
    for await (const product of productsService.reportCursor(filters)) {
      total += 1;
      const summary = categories.get(product.categoryNormalized);
      if (summary) {
        summary.count += 1;
        summary.sumCents += product.priceCents;
        summary.minCents = Math.min(summary.minCents, product.priceCents);
        summary.maxCents = Math.max(summary.maxCents, product.priceCents);
      } else {
        categories.set(product.categoryNormalized, {
          name: product.category,
          count: 1,
          sumCents: product.priceCents,
          minCents: product.priceCents,
          maxCents: product.priceCents,
        });
      }
      const row: ReportProduct = {
        name: product.name,
        category: product.category,
        categoryNormalized: product.categoryNormalized,
        sku: product.sku,
        priceCents: product.priceCents,
        stock: product.stock,
        status: product.status,
      };
      await writeLine(rowsOut, JSON.stringify(row));
      await writeLine(csvOut, csvLine(row));
    }
  } finally {
    rowsOut.end();
    csvOut.end();
    await Promise.all([finished(rowsOut), finished(csvOut)]);
  }
  // O cursor já vem por categoria: a ordem de inserção do Map é a do relatório.
  return { total, categories: [...categories.values()] };
}

async function* readRows(rowsPath: string): AsyncGenerator<ReportProduct> {
  const lines = createInterface({ input: createReadStream(rowsPath), crlfDelay: Infinity });
  for await (const line of lines) {
    if (line) yield JSON.parse(line) as ReportProduct;
  }
}

export const productsPdfProcessor = createProcessor(
  productsPdfJobSchema,
  async (data, job, { reportProgress, previousResult, saveResult }) => {
    const previousFile = previousResult?.mediaFileId;
    if (previousFile && (await mediaService.isAvailable(previousFile.toString()))) {
      logger.info({ jobId: job.id }, 'relatório já gerado em tentativa anterior; reaproveitado');
      return { mediaFileId: previousFile };
    }

    const tenant = await tenantsService.findById(data.tenantId);
    const tenantName = tenant?.name ?? 'Empresa';
    const generatedAt = new Date();
    const filters = describeFilters(data.filters);
    const base = path.join(await ensureTmpDir(), `report-${randomUUID()}`);
    const files = {
      rows: `${base}.ndjson`,
      csv: `${base}.csv`,
      draft: `${base}-draft.pdf`,
      final: `${base}.pdf`,
    };

    try {
      const { total, categories } = await collectRows(data.filters, files.rows, files.csv);
      await reportProgress(10);

      await renderCatalogDocument(
        { tenantName, generatedAt, filters, totalProducts: total, categories, rows: readRows(files.rows) },
        files.draft,
      );
      await reportProgress(70);

      const [draft, csv] = await Promise.all([readFile(files.draft), readFile(files.csv)]);
      const pdf = await finalizeCatalogPdf(draft, { tenantName, generatedAt, filters, csv });
      await writeFile(files.final, pdf, { mode: 0o640 });
      await reportProgress(90);

      const mediaFileId = await mediaService.storeReport(
        files.final,
        `catalogo-produtos-${fileTimestamp(generatedAt)}.pdf`,
      );
      await saveResult({ mediaFileId });
      logger.info({ jobId: job.id, products: total, bytes: pdf.length }, 'relatório PDF gerado');
      return { mediaFileId };
    } finally {
      // O PDF final já foi movido para o destino; o resto é temporário.
      await Promise.all(Object.values(files).map((file) => removeFile(file)));
    }
  },
  { scope: 'tenant' },
);
