// §20.1 passo 3 — pós-processamento com pdf-lib: marca d'água diagonal "Confidencial — {empresa}"
// (opacidade 0.08) em todas as páginas, metadados (título, autor, assunto, datas) e o anexo
// `produtos.csv` com os mesmos dados da tabela.
import { degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib';

import { formatDateTime, toWinAnsi } from './format.js';

export interface FinalizeOptions {
  tenantName: string;
  generatedAt: Date;
  /** Filtros aplicados (texto), registrados no assunto do PDF. */
  filters: string[];
  csv: Uint8Array;
}

const WATERMARK_ANGLE = 35;
const WATERMARK_MAX_SIZE = 54;
// brand-700 do design system.
const WATERMARK_COLOR = rgb(0, 0.353, 0.325);

export async function finalizeCatalogPdf(pdf: Uint8Array, options: FinalizeOptions): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const text = toWinAnsi(`Confidencial — ${options.tenantName}`);
  const radians = (WATERMARK_ANGLE * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    // Cabe na diagonal da página com folga.
    const size = Math.min(
      WATERMARK_MAX_SIZE,
      (Math.hypot(width, height) * 0.75) / font.widthOfTextAtSize(text, 1),
    );
    const textWidth = font.widthOfTextAtSize(text, size);
    const textHeight = font.heightAtSize(size, { descender: false });
    // Origem da linha de base para o centro do texto girado ficar no centro da página.
    page.drawText(text, {
      x: width / 2 - (textWidth / 2) * cos + (textHeight / 2) * sin,
      y: height / 2 - (textWidth / 2) * sin - (textHeight / 2) * cos,
      size,
      font,
      color: WATERMARK_COLOR,
      opacity: 0.08,
      rotate: degrees(WATERMARK_ANGLE),
    });
  }

  const tenantName = toWinAnsi(options.tenantName);
  doc.setTitle(`Catálogo de produtos — ${tenantName}`, { showInWindowTitleBar: true });
  doc.setAuthor(tenantName);
  doc.setSubject(
    `Relatório do catálogo gerado em ${formatDateTime(options.generatedAt)}. Filtros: ${
      options.filters.length > 0 ? toWinAnsi(options.filters.join('; ')) : 'nenhum'
    }.`,
  );
  doc.setKeywords(['catálogo', 'produtos', 'relatório']);
  doc.setLanguage('pt-BR');
  doc.setCreator('Mini SaaS');
  doc.setProducer('Mini SaaS (PDFKit + pdf-lib)');
  doc.setCreationDate(options.generatedAt);
  doc.setModificationDate(options.generatedAt);

  await doc.attach(options.csv, 'produtos.csv', {
    mimeType: 'text/csv',
    description: 'Produtos do relatório (mesmos dados da tabela)',
    creationDate: options.generatedAt,
    modificationDate: options.generatedAt,
  });

  return doc.save();
}
