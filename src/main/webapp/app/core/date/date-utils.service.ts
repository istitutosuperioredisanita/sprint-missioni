import { HttpClient } from '@angular/common/http';
import { Injectable, Pipe, PipeTransform, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Valore del server in Date, oppure null se manca o non si riesce a leggere. Il server manda le date
 * (LocalDate, es. la data di inserimento) come testo "gg/mm/aaaa" (MyObjectMapperProvider) e le date con ora
 * in ISO: "03/12/2026" e' il 3 dicembre, non il 12 marzo come lo leggerebbe new Date().
 */
export function leggiData(valore: unknown): Date | null {
  if (valore === null || valore === undefined || valore === '') return null;
  let data: Date;
  if (valore instanceof Date) {
    data = valore;
  } else if (typeof valore === 'number') {
    data = new Date(valore);
  } else if (typeof valore === 'string') {
    const s = valore.trim();
    const it = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
    // aaaa-mm-gg senza ora: data locale, non mezzanotte UTC
    const soloData = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (it) data = new Date(+it[3], +it[2] - 1, +it[1], +(it[4] || 0), +(it[5] || 0), +(it[6] || 0));
    else if (soloData) data = new Date(+soloData[1], +soloData[2] - 1, +soloData[3]);
    else data = new Date(s);
  } else {
    return null;
  }
  return isNaN(data.getTime()) ? null : data;
}

/**
 * Data in testo nei formati usati dall'applicazione ('dd/MM/yyyy', 'dd/MM/yyyy HH:mm', 'dd/MM/yyyy HH:mm:ss').
 * Accetta Date, millisecondi, "gg/mm/aaaa [hh:mm[:ss]]" o ISO; senza valore restituisce undefined; un testo che
 * non e' una data si restituisce cosi' com'e'.
 */
export function formattaData(
  valore: Date | string | number | null | undefined,
  formato: 'dd/MM/yyyy' | 'dd/MM/yyyy HH:mm' | 'dd/MM/yyyy HH:mm:ss',
): string | undefined {
  if (valore === null || valore === undefined || valore === '') {
    return undefined;
  }
  const data = leggiData(valore);
  if (!data) return typeof valore === 'string' ? valore : undefined;
  const giorno = `${pad(data.getDate())}/${pad(data.getMonth() + 1)}/${data.getFullYear()}`;
  if (formato === 'dd/MM/yyyy') return giorno;
  const ora = `${giorno} ${pad(data.getHours())}:${pad(data.getMinutes())}`;
  return formato === 'dd/MM/yyyy HH:mm' ? ora : `${ora}:${pad(data.getSeconds())}`;
}

/**
 * Data e ora locali in "aaaa-mm-ggThh:mm:ss", senza fuso: si usa negli indirizzi delle pagine (es. dettagli di spesa).
 * Il testo di una Date ("Fri Nov 20 2026 ... (Ora standard dell'Europa centrale)") contiene parentesi, che il router
 * di Angular legge come uscite secondarie: i parametri della rotta, compresa la modalita', risulterebbero sbagliati.
 */
export function dataOraLocale(v: string | Date): string {
  if (!(v instanceof Date)) return v;
  return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}T${pad(v.getHours())}:${pad(v.getMinutes())}:${pad(v.getSeconds())}`;
}

/**
 * Conversioni delle date da e verso il server.
 */
@Injectable({ providedIn: 'root' })
export class DateUtils {
  convertDateTimeFromServer(date: string | number | Date | null | undefined): Date | null {
    return date ? new Date(date) : null;
  }

  /** gg/mm/aaaa in Date locale. */
  convertLocalDateFromServer(date: string | null | undefined): Date | null {
    if (date) {
      const parti = date.split('/');
      return new Date(+parti[2], +parti[1] - 1, +parti[0]);
    }
    return null;
  }

  convertLocalDateToServer(date: Date | string | number | null | undefined): string | null {
    return date ? (formattaData(date, 'dd/MM/yyyy') ?? null) : null;
  }

  convertLocalDateTimeToServer(dateTime: Date | string | number | null | undefined): string | null {
    return dateTime ? (formattaData(dateTime, 'dd/MM/yyyy HH:mm') ?? null) : null;
  }

  dateformat(): string {
    return 'dd/MM/yyyy';
  }
}

/**
 * Data odierna del server (api/rest/date/today).
 */
@Injectable({ providedIn: 'root' })
export class DateService {
  private readonly http = inject(HttpClient);
  private readonly dateUtils = inject(DateUtils);

  today(): Promise<Date | null> {
    return firstValueFrom(this.http.get('api/rest/date/today', { responseType: 'text' })).then((data) =>
      this.dateUtils.convertDateTimeFromServer(data.replace(/"/g, '')),
    );
  }
}

/**
 * Pipe "dataIt": come il pipe date di Angular ma senza mai lanciare eccezioni. Un valore non interpretabile
 * (o vuoto) non deve interrompere il disegno della tabella.
 */
@Pipe({ name: 'dataIt' })
export class DataItPipe implements PipeTransform {
  transform(valore: unknown, formato: 'dd/MM/yyyy' | 'dd/MM/yyyy HH:mm' | 'dd/MM/yyyy HH:mm:ss' = 'dd/MM/yyyy'): string {
    try {
      return formattaData(valore as Date | string | number | null | undefined, formato) ?? '';
    } catch {
      return '';
    }
  }
}
