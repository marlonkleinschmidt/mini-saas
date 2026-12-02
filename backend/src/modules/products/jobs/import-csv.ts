// §20.2 — processador `import.products-csv` (fila `imports`, somente no worker). Duas leituras em
// stream do CSV: a primeira confere a estrutura (cabeçalho, sintaxe e limite de 10.000 linhas) antes
// de gravar qualquer coisa; a segunda valida cada linha com o `productInputSchema` e grava em lotes
// de 500 (upsert por SKU: reexecutar não duplica). Linhas inválidas não interrompem a importação:
// entram em `stats.errors` (até 100 detalhadas).
import { createReadStream } from 'node:fs';
import { open } from 'node:fs/promises';

import {
  PRODUCT_IMPORT_COLUMNS,
  PRODUCT_IMPORT_MAX_ERRORS,
  PRODUCT_IMPORT_MAX_ROWS,
  PRODUCT_IMPORT_REQUIRED_COLUMNS,
  productInputSchema,
  productsCsvImportJobSchema,
  type ImportStatsDTO,
  type ProductImportColumn,
  type ProductInput,
} from '@mini-saas/shared';
import { UnrecoverableError } from 'bullmq';
import { CsvError, parse, type Info } from 'csv-parse';

import { createProcessor } from '../../../base/jobs/create-processor.js';
import { logger } from '../../../core/logger.js';
import { mediaService } from '../../media/service.js';
import { productsService } from '../service.js';

const BATCH_SIZE = 500;
const MAX_RECORD_BYTES = 64 * 1024;
const HEADER_SNIFF_BYTES = 64 * 1024;

type ColumnIndexes = Partial<Record<ProductImportColumn, number>>;

interface CsvRecord {
  record: string[];
  info: Info;
}

const columnByName = new Map<string, ProductImportColumn>(
  PRODUCT_IMPORT_COLUMNS.map((column) => [column.toLowerCase(), column]),
);

// Campo do schema → coluna do CSV (o preço chega em reais e vira `priceCents`).
const FIELD_COLUMNS: Record<string, ProductImportColumn> = { priceCents: 'price' };

/** Separador do cabeçalho: `;` (Excel em pt-BR) ou `,`. */
async function detectDelimiter(filePath: string): Promise<',' | ';'> {
  const handle = await open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(HEADER_SNIFF_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, HEADER_SNIFF_BYTES, 0);
    const [header = ''] = buffer.subarray(0, bytesRead).toString('utf8').split(/\r?\n/, 1);
    const count = (char: string) => header.split(char).length - 1;
    return count(';') > count(',') ? ';' : ',';
  } finally {
    await handle.close();
  }
}

/** Registros em stream; erros de leitura do arquivo também chegam ao iterador. */
function readRecords(filePath: string, delimiter: string): AsyncIterable<CsvRecord> {
  const parser = parse({
    delimiter,
    bom: true,
    trim: true,
    skip_empty_lines: true,
    // Linha com colunas a mais ou a menos é erro daquela linha, não do arquivo.
    relax_column_count: true,
    // Aspas no meio de um campo sem aspas (comum em planilhas editadas à mão) ficam literais.
    relax_quotes: true,
    max_record_size: MAX_RECORD_BYTES,
    info: true,
  });
  createReadStream(filePath)
    .on('error', (err) => parser.destroy(err))
    .pipe(parser);
  return parser as AsyncIterable<CsvRecord>;
}

/** Cabeçalho → posição de cada coluna (sem diferenciar maiúsculas). */
function mapHeader(header: string[]): ColumnIndexes {
  const indexes: ColumnIndexes = {};
  header.forEach((name, index) => {
    const column = columnByName.get(name.trim().toLowerCase());
    if (!column) {
      throw new UnrecoverableError(
        `Coluna desconhecida no cabeçalho: "${name.slice(0, 40)}". Use: ${PRODUCT_IMPORT_COLUMNS.join(', ')}.`,
      );
    }
    if (indexes[column] !== undefined) {
      throw new UnrecoverableError(`A coluna "${column}" aparece mais de uma vez no cabeçalho.`);
    }
    indexes[column] = index;
  });
  const missing = PRODUCT_IMPORT_REQUIRED_COLUMNS.filter((column) => indexes[column] === undefined);
  if (missing.length > 0) {
    throw new UnrecoverableError(
      `Cabeçalho sem a(s) coluna(s) obrigatória(s): ${missing.join(', ')}.`,
    );
  }
  return indexes;
}

/** Erros de sintaxe do CSV (aspas, tamanho do registro) falham a importação inteira. */
function toCsvFailure(err: unknown): unknown {
  if (!(err instanceof CsvError)) return err;
  const line = typeof err.lines === 'number' ? ` perto da linha ${err.lines}` : '';
  return new UnrecoverableError(
    `Não foi possível ler o CSV${line}. Confira as aspas e o separador (vírgula ou ponto e vírgula).`,
  );
}

/** Primeira leitura: estrutura e quantidade de linhas, sem gravar nada. */
async function inspectFile(filePath: string, delimiter: string): Promise<number> {
  let rows = -1;
  try {
    for await (const { record } of readRecords(filePath, delimiter)) {
      if (rows === -1) mapHeader(record);
      rows += 1;
      if (rows > PRODUCT_IMPORT_MAX_ROWS) {
        throw new UnrecoverableError(
          `O arquivo passa do limite de ${PRODUCT_IMPORT_MAX_ROWS.toLocaleString('pt-BR')} linhas.`,
        );
      }
    }
  } catch (err) {
    throw toCsvFailure(err);
  }
  if (rows <= 0) throw new UnrecoverableError('O arquivo não tem linhas de produtos.');
  return rows;
}

/** "1234,56" ou "1234.56" (reais) → centavos. */
function parsePrice(value: string): number | string {
  if (!value) return 'Informe o preço.';
  const match = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(value);
  if (!match) return 'Preço inválido. Use o formato 1234,56 ou 1234.56.';
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

function parseStock(value: string): number | null | string {
  if (!value) return null;
  return /^\d{1,9}$/.test(value) ? Number(value) : 'Use um número inteiro maior ou igual a zero.';
}

const STATUS_ALIASES: Record<string, ProductInput['status']> = {
  active: 'active',
  ativo: 'active',
  archived: 'archived',
  arquivado: 'archived',
};

function parseStatus(value: string): { status: ProductInput['status'] } | string {
  if (!value) return { status: 'active' };
  const status = STATUS_ALIASES[value.toLowerCase()];
  return status ? { status } : 'Use active ou archived.';
}

const columnError = (column: ProductImportColumn, message: string) =>
  `Coluna ${column}: ${message}`;

/** Linha do CSV → `ProductInput` validado, ou a mensagem do primeiro problema. */
function toProductInput(
  record: string[],
  indexes: ColumnIndexes,
  columnCount: number,
): ProductInput | string {
  if (record.length !== columnCount) {
    return `A linha tem ${record.length} coluna(s); o cabeçalho tem ${columnCount}.`;
  }
  const value = (column: ProductImportColumn) => {
    const index = indexes[column];
    return index === undefined ? '' : (record[index] ?? '');
  };
  const priceCents = parsePrice(value('price'));
  if (typeof priceCents === 'string') return columnError('price', priceCents);
  const stock = parseStock(value('stock'));
  if (typeof stock === 'string') return columnError('stock', stock);
  const parsedStatus = parseStatus(value('status'));
  if (typeof parsedStatus === 'string') return columnError('status', parsedStatus);
  const { status } = parsedStatus;

  const parsed = productInputSchema.safeParse({
    name: value('name'),
    description: value('description'),
    priceCents,
    category: value('category'),
    sku: value('sku') || null,
    stock,
    status,
    imageUrl: value('imageUrl') || null,
  });
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0]!;
  const field = String(issue.path[0] ?? 'name');
  return columnError(FIELD_COLUMNS[field] ?? (field as ProductImportColumn), issue.message);
}

class ImportProgress {
  readonly stats: ImportStatsDTO;

  constructor(total: number) {
    this.stats = { total, created: 0, updated: 0, failed: 0, errors: [] };
  }

  fail(line: number, message: string): void {
    this.stats.failed += 1;
    if (this.stats.errors.length < PRODUCT_IMPORT_MAX_ERRORS) {
      this.stats.errors.push({ line, message });
    }
  }
}

export const importProductsCsvProcessor = createProcessor(
  productsCsvImportJobSchema,
  async (data, job, { reportProgress }) => {
    const filePath = await mediaService.findImportFile(data.mediaFileId);
    if (!filePath) {
      throw new UnrecoverableError('O arquivo da importação não está mais disponível. Envie de novo.');
    }
    const delimiter = await detectDelimiter(filePath);
    const total = await inspectFile(filePath, delimiter);
    await reportProgress(10);

    const progress = new ImportProgress(total);
    let indexes: ColumnIndexes = {};
    let columnCount = 0;
    let processed = 0;
    let batch: { line: number; input: ProductInput }[] = [];

    const flush = async () => {
      if (batch.length === 0) return;
      const rows = batch;
      batch = [];
      const result = await productsService.importBatch(
        data.userId,
        rows.map((row) => row.input),
      );
      progress.stats.created += result.created;
      progress.stats.updated += result.updated;
      for (const failure of result.failures) progress.fail(rows[failure.index]!.line, failure.message);
      processed += rows.length;
      await reportProgress(10 + Math.floor((processed / total) * 85));
    };

    try {
      for await (const { record, info } of readRecords(filePath, delimiter)) {
        if (columnCount === 0) {
          indexes = mapHeader(record);
          columnCount = record.length;
          continue;
        }
        const input = toProductInput(record, indexes, columnCount);
        if (typeof input === 'string') {
          progress.fail(info.lines, input);
          processed += 1;
          continue;
        }
        batch.push({ line: info.lines, input });
        if (batch.length >= BATCH_SIZE) await flush();
      }
      await flush();
    } catch (err) {
      throw toCsvFailure(err);
    } finally {
      // Mesmo com falha no meio, o que já foi gravado precisa aparecer nas telas abertas.
      if (progress.stats.created + progress.stats.updated > 0) productsService.notifyBulkChange();
    }

    const { stats } = progress;
    logger.info(
      { jobId: job.id, total, created: stats.created, updated: stats.updated, failed: stats.failed },
      'importação de produtos concluída',
    );
    return { stats };
  },
  { scope: 'tenant' },
);
