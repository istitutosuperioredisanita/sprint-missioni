import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

/** Dati della patente (it.cnr.si.missioni.domain.custom.persistence.DatiPatente). */
export interface DatiPatente {
  id?: number;
  numero?: string;
  dataRilascio?: unknown;
  dataScadenza?: unknown;
  ente?: string;
  uid?: string;
}

/** Auto propria del dipendente (it.cnr.si.missioni.domain.custom.persistence.AutoPropria). */
export interface AutoPropria {
  id?: number;
  marca?: string;
  modello?: string;
  targa?: string;
  polizzaAssicurativa?: string;
  uid?: string;
  [key: string]: unknown;
}

/** Chiamate REST di patente e auto proprie (DatiPatenteResource, AutoPropriaResource). */
@Injectable({ providedIn: 'root' })
export class AnagraficheService {
  private readonly http = inject(HttpClient);

  getDatiPatente(user: string): Observable<DatiPatente | null> {
    return this.http.get<DatiPatente | null>('api/rest/datiPatente', { params: { user } }).pipe(map((d) => d || null));
  }

  saveDatiPatente(dati: DatiPatente): Observable<unknown> {
    return this.http.post('api/rest/datiPatente', dati);
  }

  deleteDatiPatente(id: number): Observable<unknown> {
    return this.http.delete(`api/rest/datiPatente/${id}`);
  }

  getAutoProprie(user: string): Observable<AutoPropria[]> {
    return this.http.get<AutoPropria[] | null>('api/rest/autoPropria', { params: { user } }).pipe(map((a) => a ?? []));
  }

  /** Dati di un'auto gia' registrata con questa targa (anche da altri dipendenti), oggetto vuoto se assente. */
  getAutoByTarga(targa: string): Observable<AutoPropria> {
    return this.http.get<AutoPropria | null>(`api/rest/autoPropria/targa/${encodeURIComponent(targa)}`).pipe(map((a) => a ?? {}));
  }

  addAutoPropria(auto: AutoPropria): Observable<AutoPropria> {
    return this.http.post<AutoPropria>('api/rest/autoPropria', auto);
  }

  modifyAutoPropria(auto: AutoPropria): Observable<AutoPropria> {
    return this.http.put<AutoPropria>('api/rest/autoPropria', auto);
  }

  deleteAutoPropria(id: number): Observable<unknown> {
    return this.http.delete(`api/rest/autoPropria/${id}`);
  }
}

/** Targa italiana (AA000AA, senza I, O, Q, U nelle lettere), ignorando spazi, punti e trattini. */
export const TARGA_REGEX = /^[A-HJ-NP-TV-Z]{2}[0-9]{3}[A-HJ-NP-TV-Z]{2}$/;

export function normalizzaTarga(targa: string | null | undefined): string {
  return (targa ?? '').replace(/[\s.-]/g, '').toUpperCase();
}

export function targaValida(targa: string | null | undefined): boolean {
  return TARGA_REGEX.test(normalizzaTarga(targa));
}

/** Numero patente: 2 lettere, 7 cifre, 1 lettera, oppure U, 1 cifra, 7 alfanumerici, 1 lettera. */
export const NUMERO_PATENTE_REGEX = /^([A-Z]{2}[0-9]{7}[A-Z]|U[0-9][A-Z0-9]{7}[A-Z])$/i;
