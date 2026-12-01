// §21.4 / D-08 — formatação só no frontend. Datas chegam em ISO UTC e são exibidas no fuso de
// São Paulo; preço chega em centavos (inteiro, BRL).
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { formatInTimeZone } from 'date-fns-tz';

export const APP_TIME_ZONE = 'America/Sao_Paulo';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const integer = new Intl.NumberFormat('pt-BR');

/** 12990 → "R$ 129,90". */
export function formatBRL(cents: number): string {
  return brl.format(cents / 100);
}

/** 1234 → "1.234". */
export function formatNumber(value: number): string {
  return integer.format(value);
}

/** "01/12/2026 10:00" no fuso de São Paulo. */
export function formatDateTime(iso: string): string {
  return formatInTimeZone(iso, APP_TIME_ZONE, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
}

/** "01/12/2026" no fuso de São Paulo. */
export function formatDate(iso: string): string {
  return formatInTimeZone(iso, APP_TIME_ZONE, 'dd/MM/yyyy', { locale: ptBR });
}

/** "há 5 minutos" (distância independe do fuso). */
export function formatRelative(iso: string): string {
  return formatDistanceToNow(new Date(iso), { addSuffix: true, locale: ptBR });
}
