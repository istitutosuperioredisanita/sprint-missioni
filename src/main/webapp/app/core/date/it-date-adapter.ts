import { Injectable, Provider } from '@angular/core';
import { DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE, MatDateFormats, NativeDateAdapter } from '@angular/material/core';

/**
 * Date in formato gg/mm/aaaa come nel resto dell'applicazione.
 * NativeDateAdapter interpreta le date digitate con Date.parse, che non accetta gg/mm/aaaa.
 */
@Injectable()
export class ItDateAdapter extends NativeDateAdapter {
  override parse(value: unknown, parseFormat?: unknown): Date | null {
    if (typeof value === 'string') {
      const m = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\s*$/.exec(value);
      if (m) {
        const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
        const date = new Date(year, Number(m[2]) - 1, Number(m[1]));
        return date.getDate() === Number(m[1]) && date.getMonth() === Number(m[2]) - 1 ? date : this.invalid();
      }
      return value.trim() ? this.invalid() : null;
    }
    return super.parse(value, parseFormat);
  }

  override format(date: Date, displayFormat: object): string {
    if ((displayFormat as { it?: string }).it === 'input') {
      return [date.getDate(), date.getMonth() + 1].map((n) => String(n).padStart(2, '0')).join('/') + '/' + date.getFullYear();
    }
    return super.format(date, displayFormat);
  }

  override getFirstDayOfWeek(): number {
    return 1;
  }
}

const IT_DATE_FORMATS: MatDateFormats = {
  parse: { dateInput: null },
  display: {
    dateInput: { it: 'input' },
    monthYearLabel: { year: 'numeric', month: 'short' },
    dateA11yLabel: { year: 'numeric', month: 'long', day: 'numeric' },
    monthYearA11yLabel: { year: 'numeric', month: 'long' },
  },
};

/** Provider per i componenti con mat-datepicker. */
export const itDateProviders: Provider[] = [
  { provide: MAT_DATE_LOCALE, useValue: 'it-IT' },
  { provide: DateAdapter, useClass: ItDateAdapter },
  { provide: MAT_DATE_FORMATS, useValue: IT_DATE_FORMATS },
];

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
