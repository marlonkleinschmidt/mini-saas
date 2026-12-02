// §20.1 passo 2 — PDF do catálogo com PDFKit: capa (empresa, data/hora em America/Sao_Paulo e
// filtros), sumário por categoria, tabela paginada (cabeçalho repetido em cada página) e rodapé
// "Página X de Y". As linhas chegam em stream; só as páginas ficam em buffer (para o rodapé).
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

import PDFDocument from 'pdfkit';

import {
  formatBRL,
  formatDateTime,
  formatInteger,
  STATUS_LABELS,
  toWinAnsi,
} from './format.js';

import type { ReportProduct } from '../../products/service.js';

export interface CategorySummary {
  name: string;
  count: number;
  sumCents: number;
  minCents: number;
  maxCents: number;
}

export interface CatalogDocumentInput {
  tenantName: string;
  generatedAt: Date;
  /** Filtros aplicados, já em texto ("Categoria: Bebidas"); vazio = catálogo completo. */
  filters: string[];
  totalProducts: number;
  categories: CategorySummary[];
  rows: AsyncIterable<ReportProduct>;
}

// Cores do design system (brand-500/700 e night-950) sobre papel branco.
const COLORS = {
  brand: '#007f75',
  brandDark: '#005a53',
  ink: '#080d0d',
  muted: '#5b6664',
  rule: '#d5dcdb',
  stripe: '#f2f6f5',
  headerText: '#ffffff',
} as const;

const MARGIN = { top: 48, bottom: 60, left: 40, right: 40 };
const ROW_HEIGHT = 20;
const HEADER_HEIGHT = 22;
const FONT_SIZE = 8.5;

interface Column<T> {
  header: string;
  width: number;
  align?: 'left' | 'right';
  value: (row: T) => string;
}

type Doc = PDFKit.PDFDocument;

/** Tabela que quebra página sozinha e repete o cabeçalho em cada página. */
class TableWriter<T> {
  private y = 0;
  private index = 0;

  constructor(
    private readonly doc: Doc,
    private readonly columns: Column<T>[],
  ) {}

  private get bottom(): number {
    return this.doc.page.height - MARGIN.bottom;
  }

  start(y: number): void {
    this.y = y;
    this.drawHeader();
  }

  private drawHeader(): void {
    const { doc } = this;
    const width = this.columns.reduce((sum, column) => sum + column.width, 0);
    doc.rect(MARGIN.left, this.y, width, HEADER_HEIGHT).fill(COLORS.brand);
    doc.font('Helvetica-Bold').fontSize(FONT_SIZE).fillColor(COLORS.headerText);
    this.drawCells((column) => column.header, HEADER_HEIGHT);
    this.y += HEADER_HEIGHT;
    this.index = 0;
  }

  row(row: T, options: { bold?: boolean } = {}): void {
    const { doc } = this;
    if (this.y + ROW_HEIGHT > this.bottom) {
      doc.addPage();
      this.y = MARGIN.top;
      this.drawHeader();
    }
    const width = this.columns.reduce((sum, column) => sum + column.width, 0);
    if (this.index % 2 === 1) doc.rect(MARGIN.left, this.y, width, ROW_HEIGHT).fill(COLORS.stripe);
    doc
      .font(options.bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(FONT_SIZE)
      .fillColor(COLORS.ink);
    this.drawCells((column) => column.value(row), ROW_HEIGHT);
    this.y += ROW_HEIGHT;
    this.index += 1;
  }

  /** Uma linha por célula, com reticências quando o texto não cabe. */
  private drawCells(text: (column: Column<T>) => string, height: number): void {
    let x = MARGIN.left;
    for (const column of this.columns) {
      this.doc.text(toWinAnsi(text(column)), x + 5, this.y + (height - FONT_SIZE) / 2, {
        width: column.width - 10,
        height: FONT_SIZE * 1.3,
        align: column.align ?? 'left',
        ellipsis: true,
      });
      x += column.width;
    }
  }
}

function drawCover(doc: Doc, input: CatalogDocumentInput): void {
  const width = doc.page.width - MARGIN.left - MARGIN.right;
  doc.rect(0, 0, doc.page.width, 8).fill(COLORS.brand);

  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor(COLORS.brand)
    .text('CATÁLOGO DE PRODUTOS', MARGIN.left, 150, { width, characterSpacing: 2 });
  doc
    .font('Helvetica-Bold')
    .fontSize(30)
    .fillColor(COLORS.ink)
    .text(toWinAnsi(input.tenantName), MARGIN.left, doc.y + 12, { width });
  doc
    .font('Helvetica')
    .fontSize(11)
    .fillColor(COLORS.muted)
    .text(
      `Gerado em ${formatDateTime(input.generatedAt)} (horário de Brasília)`,
      MARGIN.left,
      doc.y + 10,
      { width },
    );

  const boxY = doc.y + 40;
  doc.rect(MARGIN.left, boxY, width, 0.8).fill(COLORS.rule);
  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor(COLORS.brandDark)
    .text('FILTROS APLICADOS', MARGIN.left, boxY + 18, { width, characterSpacing: 1.5 });
  const filters = input.filters.length > 0 ? input.filters : ['Nenhum (catálogo completo)'];
  doc.font('Helvetica').fontSize(11).fillColor(COLORS.ink);
  for (const filter of filters) doc.text(toWinAnsi(filter), MARGIN.left, doc.y + 6, { width });

  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor(COLORS.brandDark)
    .text('PRODUTOS NO RELATÓRIO', MARGIN.left, doc.y + 22, { width, characterSpacing: 1.5 });
  doc
    .font('Helvetica-Bold')
    .fontSize(22)
    .fillColor(COLORS.ink)
    .text(formatInteger(input.totalProducts), MARGIN.left, doc.y + 6, { width });
}

function sectionTitle(doc: Doc, title: string, description: string): number {
  const width = doc.page.width - MARGIN.left - MARGIN.right;
  doc
    .font('Helvetica-Bold')
    .fontSize(16)
    .fillColor(COLORS.ink)
    .text(title, MARGIN.left, MARGIN.top, { width });
  doc
    .font('Helvetica')
    .fontSize(9.5)
    .fillColor(COLORS.muted)
    .text(description, MARGIN.left, doc.y + 4, { width });
  return doc.y + 14;
}

const SUMMARY_COLUMNS: Column<CategorySummary>[] = [
  { header: 'Categoria', width: 195, value: (row) => row.name },
  { header: 'Produtos', width: 60, align: 'right', value: (row) => formatInteger(row.count) },
  {
    header: 'Preço médio',
    width: 90,
    align: 'right',
    value: (row) => formatBRL(Math.round(row.sumCents / row.count)),
  },
  { header: 'Mínimo', width: 85, align: 'right', value: (row) => formatBRL(row.minCents) },
  { header: 'Máximo', width: 85, align: 'right', value: (row) => formatBRL(row.maxCents) },
];

const PRODUCT_COLUMNS: Column<ReportProduct>[] = [
  { header: 'Nome', width: 175, value: (row) => row.name },
  { header: 'Categoria', width: 95, value: (row) => row.category },
  { header: 'SKU', width: 70, value: (row) => row.sku ?? '—' },
  { header: 'Preço', width: 70, align: 'right', value: (row) => formatBRL(row.priceCents) },
  {
    header: 'Estoque',
    width: 45,
    align: 'right',
    value: (row) => (row.stock === null ? '—' : formatInteger(row.stock)),
  },
  { header: 'Status', width: 60, value: (row) => STATUS_LABELS[row.status] },
];

function drawFooters(doc: Doc, tenantName: string): void {
  const { start, count } = doc.bufferedPageRange();
  const label = toWinAnsi(`Catálogo de produtos — ${tenantName}`);
  for (let index = start; index < start + count; index += 1) {
    doc.switchToPage(index);
    // Sem margem inferior durante o rodapé: senão o PDFKit criaria uma página nova.
    const bottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = doc.page.height - 36;
    const width = doc.page.width - MARGIN.left - MARGIN.right;
    doc.rect(MARGIN.left, y - 8, width, 0.6).fill(COLORS.rule);
    doc.font('Helvetica').fontSize(8).fillColor(COLORS.muted);
    doc.text(label, MARGIN.left, y, { width: width - 90, height: 10, ellipsis: true });
    doc.text(`Página ${index - start + 1} de ${count}`, MARGIN.left, y, {
      width,
      align: 'right',
    });
    doc.page.margins.bottom = bottomMargin;
  }
}

/** Gera o PDF em `outputPath` (arquivo novo, permissão 640). */
export async function renderCatalogDocument(
  input: CatalogDocumentInput,
  outputPath: string,
): Promise<void> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: MARGIN,
    bufferPages: true,
    info: { Title: 'Catálogo de produtos', Author: toWinAnsi(input.tenantName) },
  });
  const output = createWriteStream(outputPath, { mode: 0o640 });
  doc.pipe(output);

  drawCover(doc, input);

  doc.addPage();
  const summaryTop = sectionTitle(
    doc,
    'Sumário por categoria',
    'Quantidade de produtos e preços (médio, mínimo e máximo) de cada categoria do relatório.',
  );
  const summary = new TableWriter(doc, SUMMARY_COLUMNS);
  summary.start(summaryTop);
  for (const category of input.categories) summary.row(category);
  if (input.categories.length > 1) {
    const all = input.categories.reduce(
      (acc, row) => ({
        name: 'Total',
        count: acc.count + row.count,
        sumCents: acc.sumCents + row.sumCents,
        minCents: Math.min(acc.minCents, row.minCents),
        maxCents: Math.max(acc.maxCents, row.maxCents),
      }),
      { name: 'Total', count: 0, sumCents: 0, minCents: Infinity, maxCents: -Infinity },
    );
    summary.row(all, { bold: true });
  }

  doc.addPage();
  const tableTop = sectionTitle(
    doc,
    'Produtos',
    'Ordenados por categoria e nome. Os mesmos dados estão no anexo produtos.csv deste PDF.',
  );
  if (input.totalProducts === 0) {
    doc
      .font('Helvetica')
      .fontSize(11)
      .fillColor(COLORS.muted)
      .text('Nenhum produto encontrado com os filtros aplicados.', MARGIN.left, tableTop);
  } else {
    const table = new TableWriter(doc, PRODUCT_COLUMNS);
    table.start(tableTop);
    for await (const row of input.rows) table.row(row);
  }

  drawFooters(doc, input.tenantName);
  doc.end();
  await finished(output);
}
