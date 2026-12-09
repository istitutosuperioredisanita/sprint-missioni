import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { AccessTokenService } from '../../core/auth/access-token.service';

/** Ordine di missione come lo restituisce api/rest/ordiniMissione/list. */
export interface OrdineMissione {
  id: number;
  anno: number;
  numero: number;
  dataInserimento?: string;
  uid?: string;
  uoRich?: string;
  stato?: string;
  decodeStato?: string;
  statoFlusso?: string;
  decodeStatoFlusso?: string;
  noteRespingi?: string;
  destinazione?: string;
  oggetto?: string;
  richiestaAnticipo?: string;
  anticipoEffettuato?: string;
  dataInizioMissione?: string;
  dataFineMissione?: string;
}

/** Rimborso di missione come lo restituisce api/rest/rimborsoMissione/list. */
export interface RimborsoMissione extends OrdineMissione {
  ordineMissione?: { anno?: number; numero?: number };
}

/** Valori del filtro "Stati" (ProxyService.valueFiltroStati / valueFiltroStatiRimb). */
export const FILTRO_STATI = [
  { stato: 'Tutti', value: 'T' },
  { stato: 'Da annullare', value: 'DA ANN' },
  { stato: 'Da inviare alla firma', value: 'DA INV' },
  { stato: 'Da confermare', value: 'DA CONF' },
  { stato: 'Da approvare', value: 'DA APP' },
] as const;
export type FiltroStato = (typeof FILTRO_STATI)[number]['value'];

/** Valori del filtro "Ordini di Missione" (ProxyService.valueStatoOrdineMissione). */
export const STATO_RIMBORSO_ORDINE = [
  { stato: 'Tutti', value: 'T' },
  { stato: 'Da Rimborsare', value: 'N' },
  { stato: 'Gia Rimborsati', value: 'R' },
] as const;

type Params = Record<string, string | number | boolean | null | undefined>;

/** Parametri senza i valori vuoti. */
function params(values: Params): HttpParams {
  let p = new HttpParams();
  for (const [k, v] of Object.entries(values)) {
    if (v !== null && v !== undefined && v !== '') p = p.set(k, String(v));
  }
  return p;
}

/** Data nel formato gg/mm/aaaa atteso dai filtri del backend (DateUtils.PATTERN_DATE). */
export function dataFiltro(d: Date | null | undefined): string | null {
  if (!d) return null;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** Chiamate REST degli elenchi (OrdineMissioneResource, RimborsoMissioneResource). */
@Injectable({ providedIn: 'root' })
export class ElenchiService {
  private readonly http = inject(HttpClient);
  private readonly tokens = inject(AccessTokenService);

  /** Ordini filtrati per stato del flusso: la ricerca generica oppure uno degli elenchi "da ...". */
  ordini(stato: FiltroStato, filtri: Params, filtroAnticipo: string | null): Observable<OrdineMissione[]> {
    const user = filtri['user'];
    const elenchi: Record<Exclude<FiltroStato, 'T'>, string> = {
      'DA ANN': 'listDaAnnullare',
      'DA INV': 'listDaInviareAllaFirma',
      'DA CONF': 'listDaConfermare',
      'DA APP': 'listDaApprovare',
    };
    const url = stato === 'T' ? 'api/rest/ordiniMissione/list' : `api/rest/ordiniMissione/${elenchi[stato]}`;
    const p = stato === 'T' ? { ...filtri, filtroAnticipo } : { user, filtroAnticipo };
    return this.list<OrdineMissione>(url, p);
  }

  rimborsi(stato: FiltroStato, filtri: Params): Observable<RimborsoMissione[]> {
    const elenchi: Record<Exclude<FiltroStato, 'T'>, string> = {
      'DA ANN': 'listDaAnnullare',
      'DA INV': 'listDaInviareAllaFirma',
      'DA CONF': 'listDaConfermare',
      'DA APP': 'listDaApprovare',
    };
    if (stato === 'T') return this.list<RimborsoMissione>('api/rest/rimborsoMissione/list', filtri);
    return this.list<RimborsoMissione>(`api/rest/rimborsiMissione/${elenchi[stato]}`, { user: filtri['user'] });
  }

  ordiniDaRendereDefinitivi(filtri: Params): Observable<OrdineMissione[]> {
    return this.list<OrdineMissione>('api/rest/ordiniMissione/listToFinal', filtri);
  }

  /**
   * Scarica la stampa PDF di un ordine o rimborso. Il documento vuoto e' un errore.
   * Il token va nella URL perche' l'endpoint e' pubblico (api/rest/public/print...).
   */
  stampa(tipo: 'ordine' | 'rimborso', idMissione: number): Observable<void> {
    const url = tipo === 'ordine' ? 'api/rest/public/printOrdineMissione' : 'api/rest/public/printRimborsoMissione';
    return this.http
      .get(url, {
        params: params({ idMissione, token: this.tokens.getToken() }),
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((res: HttpResponse<Blob>) => {
          if (!res.body || res.body.size === 0) throw new Error('Il documento ricevuto è vuoto');
          salvaFile(res.body, nomeFile(res) ?? `${tipo === 'ordine' ? 'OrdineMissione' : 'RimborsoMissione'}${idMissione}.pdf`);
        }),
      );
  }

  private list<T>(url: string, p: Params): Observable<T[]> {
    return this.http.get<T[] | null>(url, { params: params(p) }).pipe(map((r) => r ?? []));
  }
}

function nomeFile(res: HttpResponse<Blob>): string | null {
  const cd = res.headers.get('Content-Disposition') ?? '';
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd);
  return m ? decodeURIComponent(m[1]) : null;
}

function salvaFile(blob: Blob, nome: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  });
}
