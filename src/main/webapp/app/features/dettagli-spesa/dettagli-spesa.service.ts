import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { TipoSpesa } from '../../core/modelli/modelli';
import { formattaEuro } from '../../core/formato/formato';

/** Missione (ordine o rimborso) letta con getById: servono id, testata, stato e dati per i tipi di spesa. */
export interface MissioneDettagli {
  id: number;
  numero?: number;
  destinazione?: string;
  dataInserimento?: string;
  stato?: string;
  statoFlusso?: string;
  stateFlows?: string;
  nazione?: unknown;
  trattamento?: string;
  inquadramento?: unknown;
  importoPresunto?: number | string | null;
  [altro: string]: unknown;
}

/**
 * Dettaglio di spesa (presunta per l'ordine, effettiva per il rimborso), come lo scambia il backend.
 * dataSpesa e' nel formato del server (gg/mm/aaaa, DateUtils.convertLocalDateToServer).
 */
export interface DettaglioSpesa {
  id?: number;
  dataSpesa?: string | null;
  cdTiSpesa?: string;
  dsTiSpesa?: string;
  dsSpesa?: string;
  importoEuro?: number | null;
  importo?: number;
  cdDivisa?: string;
  cambio?: number;
  giustificativo?: string | boolean;
  pasto?: boolean;
  rimborso?: boolean;
  trasporto?: boolean;
  alloggio?: boolean;
  ammissibileOrdine?: boolean;
  ammissibileRimborso?: boolean;
  tiCdTiSpesa?: string;
  cdTiPasto?: string | null;
  flSpesaAnticipata?: string;
  flSpesaTracciata?: string;
  kmPercorsi?: number | string | null;
  localitaSpostamento?: string | null;
  esercizioOriginaleObbligazione?: unknown;
  idRimborsoImpegni?: unknown;
  pgObbligazione?: unknown;
  voce?: unknown;
  dsVoce?: unknown;
  ordineMissione?: unknown;
  rimborsoMissione?: unknown;
  [altro: string]: unknown;
}

/** Impegno del rimborso (api/rest/rimborsoMissione/impegno/getImpegni). */
export interface ImpegnoRimborso {
  id: number;
  esercizioOriginaleObbligazione?: unknown;
  pgObbligazione?: unknown;
  voce?: unknown;
  dsVoce?: unknown;
}

/** Endpoint delle due pagine: stessi URL di OrdineMissioneDettagliService e RimborsoMissioneDettagliService. */
export type TipoMissione = 'ordineMissione' | 'rimborsoMissione';

@Injectable({ providedIn: 'root' })
export class DettagliSpesaService {
  private readonly http = inject(HttpClient);

  /** ElencoOrdiniMissioneService / ElencoRimborsiMissioneService.findById */
  missione(tipo: TipoMissione, id: number | string): Observable<MissioneDettagli | null> {
    return this.http.get<MissioneDettagli | null>(`api/rest/${tipo}/getById`, { params: { id } });
  }

  dettagli(tipo: TipoMissione, id: number | string): Observable<DettaglioSpesa[]> {
    const param = tipo === 'ordineMissione' ? 'idOrdineMissione' : 'idRimborsoMissione';
    return this.http
      .get<DettaglioSpesa[] | null>(`api/rest/${tipo}/dettagli/get`, { params: { [param]: id } })
      .pipe(map((d) => d ?? []));
  }

  crea(tipo: TipoMissione, dettaglio: DettaglioSpesa): Observable<DettaglioSpesa | null> {
    return this.http.post<DettaglioSpesa | null>(`api/rest/${tipo}/dettagli/create`, dettaglio);
  }

  modifica(tipo: TipoMissione, dettaglio: DettaglioSpesa): Observable<DettaglioSpesa> {
    return this.http.put<DettaglioSpesa>(`api/rest/${tipo}/dettagli/modify`, dettaglio);
  }

  elimina(tipo: TipoMissione, id: number): Observable<unknown> {
    return this.http.delete(`api/rest/${tipo}/dettagli/${id}`);
  }

  /** ElencoRimborsiMissioneService.findRimborsoImpegni */
  impegni(idRimborso: number | string): Observable<ImpegnoRimborso[]> {
    return this.http
      .get<ImpegnoRimborso[] | null>('api/rest/rimborsoMissione/impegno/getImpegni', { params: { idRimborsoMissione: idRimborso } })
      .pipe(map((d) => d ?? []));
  }
}

/** tiCdTiSpesa dai flag del tipo di spesa (nell'ordine: pasto, km, trasporto, alloggio). */
export function tiCdTiSpesa(t: TipoSpesa): string {
  return t.fl_pasto ? 'P' : t.fl_rimborso_km ? 'R' : t.fl_trasporto ? 'T' : t.fl_alloggio ? 'A' : 'N';
}

/** Data del server (gg/mm/aaaa) in Date locale, come DateUtils.convertLocalDateFromServer. */
export function daServer(data: string | null | undefined): Date | null {
  if (!data) {
    return null;
  }
  const [g, m, a] = data.split('/');
  return new Date(Number(a), Number(m) - 1, Number(g));
}

/** Date in gg/mm/aaaa, come DateUtils.convertLocalDateToServer e il filtro date:'dd/MM/yyyy'. */
export function aServer(data: Date | null | undefined): string | null {
  if (!data || isNaN(data.getTime())) {
    return null;
  }
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(data.getDate())}/${p(data.getMonth() + 1)}/${data.getFullYear()}`;
}

/** Data della testata (dataInserimento ISO o gg/mm/aaaa) in gg/mm/aaaa. */
export function dataTestata(v: string | undefined): string {
  if (!v) {
    return '';
  }
  if (v.includes('/')) {
    return v;
  }
  return aServer(new Date(v)) ?? '';
}

/** Importo in euro (formato italiano, formattaEuro). */
export function euro(v: number | null | undefined): string {
  return formattaEuro(v);
}

/** Somma degli importi in euro, come getTotaleDettagliSpesa (piu' la riga in inserimento se ha un importo). */
export function totale(righe: DettaglioSpesa[], nuova: DettaglioSpesa | null, filtro: (d: DettaglioSpesa) => boolean = () => true): number {
  let t = 0;
  for (const d of righe) {
    if (filtro(d)) {
      t += Number(d.importoEuro) || 0;
    }
  }
  if (nuova && nuova.importoEuro && filtro(nuova)) {
    t += Number(nuova.importoEuro);
  }
  return t;
}

/** Arrotondamento al centesimo (Math.round(x * 100) / 100). */
export function centesimi(v: number): number {
  return Math.round(v * 100) / 100;
}
