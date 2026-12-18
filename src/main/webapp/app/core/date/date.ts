import { Pipe, PipeTransform } from '@angular/core';

import { leggiData } from './date-utils.service';

/** Data restituita dal backend (LocalDateTime ISO, o array [a, m, g, ...]) come Date locale senza ora. */
export function fromServerDate(value: unknown): Date | null {
  if (Array.isArray(value) && value.length >= 3) {
    return new Date(Number(value[0]), Number(value[1]) - 1, Number(value[2]));
  }
  if (typeof value === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  if (typeof value === 'number') {
    const d = new Date(value);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  return null;
}

/**
 * Data per il backend senza fuso orario (aaaa-mm-ggT00:00:00),
 * altrimenti il server la salva un giorno prima.
 */
export function toServerDate(date: Date | null | undefined): string | null {
  if (!date) return null;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T00:00:00`;
}

/** Soglie per l'unita' della data relativa: fino a 60 secondi, 60 minuti, 24 ore, 30 giorni, 12 mesi. */
const UNITA: [Intl.RelativeTimeFormatUnit, number][] = [
  ['second', 60],
  ['minute', 60],
  ['hour', 24],
  ['day', 30],
  ['month', 12],
  ['year', Number.POSITIVE_INFINITY],
];
const SECONDI: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: 86400, month: 2592000, year: 31536000 };

/**
 * Data relativa con Intl.RelativeTimeFormat, nella lingua dell'interfaccia: "2 giorni fa", "ieri", "3 ore fa",
 * "adesso". Senza data valida: stringa vuota.
 */
export function tempoRelativo(valore: unknown, lingua = 'it', adesso: number = Date.now()): string {
  const data = leggiData(valore);
  if (!data) return '';
  const formato = new Intl.RelativeTimeFormat(lingua, { numeric: 'auto' });
  const differenza = (data.getTime() - adesso) / 1000;
  for (const [unita, limite] of UNITA) {
    const quante = differenza / SECONDI[unita];
    if (Math.abs(quante) < limite) return formato.format(Math.round(quante), unita);
  }
  return '';
}

/** `{{ data | tempoRelativo: lingua }}`: data relativa (vedi tempoRelativo). */
@Pipe({ name: 'tempoRelativo' })
export class TempoRelativoPipe implements PipeTransform {
  transform(valore: unknown, lingua = 'it'): string {
    return tempoRelativo(valore, lingua);
  }
}
