// Textos do relatório PDF (§20.1). As fontes padrão do PDF (Helvetica, no PDFKit e no pdf-lib) só
// têm os caracteres WinAnsi: o resto (emoji, outros alfabetos) vira "?" em vez de quebrar a geração.
import type { ProductStatus } from '@mini-saas/shared';

// Além do Latin-1 imprimível, os caracteres extras do WinAnsi (€, aspas curvas, travessão...).
const WIN_ANSI_EXTRA = new Set([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152,
  0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a,
  0x0153, 0x017e, 0x0178,
]);

const isWinAnsi = (code: number): boolean =>
  (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRA.has(code);

export function toWinAnsi(text: string): string {
  let result = '';
  for (const char of text.normalize('NFC')) {
    const code = char.codePointAt(0)!;
    if (isWinAnsi(code)) result += char;
    else if (/\s/.test(char)) result += ' ';
    else result += '?';
  }
  return result;
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const integer = new Intl.NumberFormat('pt-BR');
const dateTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  dateStyle: 'short',
  timeStyle: 'short',
});

/** "R$ 1.234,56" com espaço comum (o Intl usa espaço inseparável). */
export const formatBRL = (cents: number): string => brl.format(cents / 100).replace(/\s/g, ' ');
export const formatInteger = (value: number): string => integer.format(value);
export const formatDateTime = (date: Date): string => dateTime.format(date);

/** Carimbo para o nome do arquivo: `2026-12-01-1530` (horário de Brasília). */
export function fileTimestamp(date: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}-${parts.hour}${parts.minute}`;
}

export const STATUS_LABELS: Record<ProductStatus, string> = {
  active: 'Ativo',
  archived: 'Arquivado',
};
