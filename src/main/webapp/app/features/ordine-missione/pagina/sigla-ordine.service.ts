import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { APP_FOR_REST, COSTANTI, URL_REST } from '../../../core/costanti/costanti';

const SIGLA = `${URL_REST.STANDARD}${APP_FOR_REST.SIGLA}/`;
const MAX_ELEMENTI = COSTANTI.DEFAULT_VALUE_MAX_ITEM_FOR_PAGE_SIGLA_REST;
const CDS_SAC = COSTANTI.CDS_SAC;
const UO_STANDARD_SAC = COSTANTI.UO_STANDARD_SAC;

export interface Cds {
  cd_proprio_unita: string;
  ds_unita_organizzativa: string;
}
export interface Nazione {
  pg_nazione: number;
  ds_nazione: string;
}
export interface Cdr {
  cd_centro_responsabilita: string;
  ds_cdr: string;
}
export interface Modulo {
  pg_progetto: number;
  cd_progetto?: string;
  ds_progetto?: string;
  codice_fiscale_responsabile?: string;
}
export interface Gae {
  cd_linea_attivita: string;
  ds_linea_attivita: string;
}
export interface Voce {
  cd_elemento_voce: string;
  ds_elemento_voce: string;
  fl_missioni_presidenza?: boolean;
}

interface Clausola {
  condition: 'AND';
  fieldName: string;
  operator: string;
  fieldValue: unknown;
}
const clausola = (fieldName: string, operator: string, fieldValue: unknown): Clausola => ({ condition: 'AND', fieldName, operator, fieldValue });

/**
 * Ricerche SIGLA dell'ordine di missione (api/proxy/SIGLA/?proxyURL=...), con le clausole
 * per CdS, UO, CdR, GAE, voce e impegno.
 */
@Injectable({ providedIn: 'root' })
export class SiglaOrdineService {
  private readonly http = inject(HttpClient);

  private elenco<T>(proxyURL: string, orderBy: { name: string; type: 'ASC' | 'DESC' }[] | null, clauses: Clausola[]): Observable<T[] | undefined> {
    const body: Record<string, unknown> = { activePage: 0, maxItemsPerPage: MAX_ELEMENTI };
    if (orderBy) body['orderBy'] = orderBy;
    body['clauses'] = clauses;
    return this.http.post<{ elements?: T[] } | null>(SIGLA, body, { params: { proxyURL } }).pipe(map((r) => (r ? r.elements : undefined)));
  }

  /** restCds / restCdsCompetenza */
  cds(anno: number): Observable<Cds[] | undefined> {
    return this.elenco('ConsCdSAction.json', [{ name: 'cd_proprio_unita', type: 'ASC' }], [clausola('esercizio_fine', '>=', anno)]);
  }

  /** restNazioni: nazioni estere */
  nazioni(): Observable<Nazione[] | undefined> {
    return this.elenco('ConsNazioneAction.json', [{ name: 'ds_nazione', type: 'ASC' }], [clausola('ti_nazione', '!=', 'I')]);
  }

  /** restCdr */
  cdr(uo: string): Observable<Cdr[] | undefined> {
    return this.elenco('ConsCdRAction.json', [{ name: 'cd_centro_responsabilita', type: 'ASC' }], [clausola('cd_unita_organizzativa', '=', uo)]);
  }

  /** restModulo: con il progetto si cerca per progetto, altrimenti per UO (le UO del CdS SAC usano la UO standard). */
  moduli(anno: number, uo: string, pgProgetto: number | null | undefined): Observable<Modulo[] | undefined> {
    const base = [clausola('livello', '=', 2), clausola('fl_utilizzabile', '=', true), clausola('esercizio', '=', anno)];
    const uoRicerca = uo.substring(0, 3) === CDS_SAC ? UO_STANDARD_SAC : uo;
    const clauses = pgProgetto ? [...base, clausola('pg_progetto', '=', pgProgetto)] : [...base, clausola('cd_unita_organizzativa', '=', uoRicerca)];
    return this.elenco('ConsProgettiAction.json', [{ name: 'cd_progetto', type: 'ASC' }], clauses);
  }

  /** restGae: il chiamante garantisce che almeno uno tra cdr, modulo e uo sia valorizzato. */
  gae(anno: number, modulo: number | null | undefined, cdr: string | null | undefined, uo: string | null | undefined): Observable<Gae[] | undefined> {
    let clauses: Clausola[] = [];
    if (modulo) {
      if (cdr) {
        clauses = [
          clausola('esercizio', '=', anno),
          clausola('pg_progetto', '=', modulo),
          clausola('cd_centro_responsabilita', '=', cdr),
          clausola('ti_gestione', '!=', 'E'),
          clausola('cd_centro_responsabilita', 'LIKE', cdr.substring(0, 3) + '%'),
        ];
      } else if (uo) {
        clauses = [
          clausola('esercizio', '=', anno),
          clausola('pg_progetto', '=', modulo),
          clausola('ti_gestione', '!=', 'E'),
          clausola('cd_centro_responsabilita', 'LIKE', uo.substring(0, 3) + '%'),
        ];
      }
    } else if (cdr) {
      clauses = [
        clausola('esercizio', '=', anno),
        clausola('cd_centro_responsabilita', '=', cdr),
        clausola('ti_gestione', '!=', 'E'),
        clausola('cd_centro_responsabilita', 'LIKE', cdr.substring(0, 3) + '%'),
      ];
    }
    return this.elenco('ConsGAEAction.json', [{ name: 'cd_linea_attivita', type: 'ASC' }], clauses);
  }

  /** restCapitoli: voci di bilancio, con o senza il flag della presidenza. */
  voci(anno: number, presidente: string | undefined): Observable<Voce[] | undefined> {
    return this.elenco(
      'ConsCapitoloAction.json',
      [{ name: 'cd_elemento_voce', type: 'ASC' }],
      [
        clausola('esercizio', '=', anno),
        clausola('ti_gestione', '=', 'S'),
        clausola('ti_elemento_voce', '=', 'C'),
        clausola('fl_solo_residuo', '=', false),
        clausola('fl_missioni', '=', true),
        clausola('ti_appartenenza', '=', 'D'),
        clausola('fl_missioni_presidenza', '=', presidente === 'S'),
      ],
    );
  }

  /** restCapitoli del rimborso: voci di bilancio delle missioni, senza il filtro della presidenza. */
  vociMissioni(anno: number): Observable<Voce[] | undefined> {
    return this.elenco(
      'ConsCapitoloAction.json',
      [{ name: 'cd_elemento_voce', type: 'ASC' }],
      [
        clausola('esercizio', '=', anno),
        clausola('ti_gestione', '=', 'S'),
        clausola('ti_elemento_voce', '=', 'C'),
        clausola('fl_solo_residuo', '=', false),
        clausola('fl_missioni', '=', true),
        clausola('ti_appartenenza', '=', 'D'),
      ],
    );
  }

  /** CUP della GAE (restapi/missioni/gae/{cdr}/{gae}/cup). */
  cup(cdr: string, gae: string): Observable<string[]> {
    const proxyURL = `restapi/missioni/gae/${cdr}/${encodeURIComponent(gae)}/cup`;
    return this.http.get<{ cup?: string[] } | null>(SIGLA, { params: { proxyURL } }).pipe(map((r) => (r && r.cup) || []));
  }

  /** Dati dell'impegno (finestra "Info disponibilita'"): con la GAE si usa l'impegno per GAE. */
  impegno(anno: number, cds: string, uo: string, annoImpegno: number, numero: number, gae: string | null | undefined): Observable<Impegno[] | undefined> {
    const clauses = gae
      ? [
          clausola('esercizio', '=', anno),
          clausola('cdUnitaOrganizzativa', '=', uo),
          clausola('cdCds', '=', cds),
          clausola('esercizioOriginale', '=', annoImpegno),
          clausola('pgObbligazione', '=', numero),
          clausola('cdLineaAttivita', '=', gae),
        ]
      : [
          clausola('esercizio', '=', anno),
          clausola('cdCds', '=', cds),
          clausola('cdUnitaOrganizzativa', '=', uo),
          clausola('esercizioOriginale', '=', annoImpegno),
          clausola('pgObbligazione', '=', numero),
        ];
    const body = { activePage: 0, maxItemsPerPage: 1000, orderBy: [{ name: 'esercizio', type: 'DESC' }], clauses };
    return this.http
      .post<{ elements?: Impegno[] } | null>(SIGLA, body, { params: { proxyURL: gae ? 'ConsImpegnoGaeAction.json' : 'ConsImpegnoAction.json' } })
      .pipe(map((r) => (r ? r.elements : undefined)));
  }

  /** Stato dell'impegno (PROVVISORIO / DEFINITIVO). */
  statoImpegno(i: Impegno): Observable<string | null> {
    const proxyURL = `restapi/missioni/impegno/${i.cdCds}/${i.esercizio}/${i.pgObbligazione}/${i.esercizioOriginale}/stato`;
    return this.http
      .get<{ elements?: { statoObbligazione?: string }[] } | null>(SIGLA, { params: { proxyURL } })
      .pipe(map((r) => (r?.elements && r.elements[0] ? (r.elements[0].statoObbligazione ?? null) : null)));
  }
}

export interface Impegno {
  cdCds: string;
  esercizio: number;
  esercizioOriginale: number;
  pgObbligazione: number;
  dsObbligazione?: string;
  imScadenzaComp?: number;
  imAssociatoDocAmmComp?: number;
  imScadenzaRes?: number;
  imAssociatoDocAmmRes?: number;
}
