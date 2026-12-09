import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

/** Ordine di missione collegato (api/rest/ordineMissione/getById). */
export interface OrdineCollegato {
  id: number;
  numero?: number;
  dataInserimento?: string;
  stato?: string;
  [key: string]: unknown;
}

/** Richiesta di taxi, auto a noleggio o auto propria per un ordine di missione. */
export interface RichiestaMezzo {
  id?: number;
  ordineMissione?: OrdineCollegato;
  [key: string]: unknown;
}

export interface Spostamento {
  id?: number;
  percorsoDa?: string;
  percorsoA?: string;
  [key: string]: unknown;
}

/** Tipo di richiesta: decide URL, campi e testi. */
export type TipoMezzo = 'taxi' | 'autoNoleggio' | 'autoPropria';

/** Differenze di URL tra le tre richieste (TaxiOrdineMissioneService, AutoNoleggioOrdineMissioneService, ...). */
export const PARAMETRO_SPOSTAMENTI: Record<TipoMezzo, string> = {
  taxi: 'idTaxi',
  autoNoleggio: 'idAutoNoleggio',
  autoPropria: 'idAutoPropriaOrdineMissione',
};

/** Campo dello spostamento che collega la richiesta (createSpostamento). */
export const CAMPO_RICHIESTA: Record<TipoMezzo, string> = {
  taxi: 'taxi',
  autoNoleggio: 'autoNoleggio',
  autoPropria: 'ordineMissioneAutoPropria',
};

const base = (tipo: TipoMezzo) => `api/rest/ordineMissione/${tipo}`;

/**
 * Chiamate REST di OrdineMissioneTaxiResource, OrdineMissioneAutoNoleggioResource e
 * OrdineMissioneAutoPropriaResource.
 */
@Injectable({ providedIn: 'root' })
export class MezziService {
  private readonly http = inject(HttpClient);

  ordine(id: number | string): Observable<OrdineCollegato> {
    return this.http.get<OrdineCollegato>('api/rest/ordineMissione/getById', { params: { id } });
  }

  get(tipo: TipoMezzo, idMissione: number | string): Observable<RichiestaMezzo | null> {
    return this.http.get<RichiestaMezzo | null>(`${base(tipo)}/get`, { params: { idMissione } });
  }

  spostamenti(tipo: TipoMezzo, id: number): Observable<Spostamento[] | null> {
    return this.http.get<Spostamento[] | null>(`${base(tipo)}/getSpostamenti`, { params: { [PARAMETRO_SPOSTAMENTI[tipo]]: id } });
  }

  create(tipo: TipoMezzo, r: RichiestaMezzo): Observable<RichiestaMezzo> {
    return this.http.post<RichiestaMezzo>(`${base(tipo)}/create`, r);
  }

  modify(tipo: TipoMezzo, r: RichiestaMezzo): Observable<unknown> {
    return this.http.put(`${base(tipo)}/modify`, r);
  }

  delete(tipo: TipoMezzo, id: number): Observable<unknown> {
    return this.http.delete(`${base(tipo)}/${id}`);
  }

  createSpostamento(tipo: TipoMezzo, s: Spostamento): Observable<Spostamento> {
    return this.http.post<Spostamento>(`${base(tipo)}/createSpostamento`, s);
  }

  modifySpostamento(tipo: TipoMezzo, s: Spostamento): Observable<unknown> {
    return this.http.put(`${base(tipo)}/modifySpostamento`, s);
  }

  deleteSpostamento(tipo: TipoMezzo, id: number): Observable<unknown> {
    return this.http.delete(`${base(tipo)}/spostamenti/${id}`);
  }

  /** Auto registrate dal dipendente (AutoProprieService). */
  autoProprie(user: string): Observable<Record<string, unknown>[] | null> {
    return this.http.get<Record<string, unknown>[] | null>('api/rest/autoPropria', { params: { user } });
  }

  /** Patente del dipendente (DatiPatenteServiceUser). */
  datiPatente(user: string): Observable<Record<string, unknown> | null> {
    return this.http.get<Record<string, unknown> | null>('api/rest/datiPatente', { params: { user } });
  }
}

/**
 * Confronto come angular.equals: si ignorano le proprieta' undefined, quelle che iniziano con '$'
 * e le funzioni. Serve al controllo di "Chiudi" (stato iniziale non modificato).
 */
export function uguali(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as unknown[];
    return a.length === bb.length && a.every((v, i) => uguali(v, bb[i]));
  }
  const ok = (k: string, v: unknown) => !k.startsWith('$') && v !== undefined && typeof v !== 'function';
  const ea = Object.entries(a as object).filter(([k, v]) => ok(k, v));
  const eb = Object.entries(b as object).filter(([k, v]) => ok(k, v));
  if (ea.length !== eb.length) return false;
  const mb = new Map(eb);
  return ea.every(([k, v]) => mb.has(k) && uguali(v, mb.get(k)));
}
