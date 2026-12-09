import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { dataPerServer, Ordine } from '../../ordine-missione/pagina/ordine-missione.service';

/** Rimborso di missione come lo scambia il backend (RimborsoMissione.java): solo i campi usati dalla pagina sono tipizzati. */
export interface Rimborso {
  id?: number;
  anno?: number;
  numero?: number;
  uid?: string;
  dataInserimento?: string | Date | null;
  dataInizioMissione?: string | Date | null;
  dataFineMissione?: string | Date | null;
  dataInizioEstero?: string | Date | null;
  dataFineEstero?: string | Date | null;
  stato?: string;
  statoFlusso?: string;
  decodeStato?: string;
  decodeStatoFlusso?: string;
  decodeStatoInvioSigla?: string;
  idSigla?: number | string | null;
  commentoFlusso?: string;
  statoPagamento?: string;
  idOrdineMissione?: number | null;
  ordineMissione?: Ordine | null;
  tipoMissione?: string;
  trattamento?: string | null;
  nazione?: number | null;
  destinazione?: string;
  oggetto?: string;
  note?: string;
  noteSegreteria?: string;
  noteRespingi?: string;
  modpag?: string | null;
  tipoPagamento?: string | null;
  pgBanca?: number | null;
  iban?: string | null;
  cdTerzoSigla?: number | null;
  altreSpeseAntImporto?: number | null;
  speseTerziImporto?: number | null;
  speseTerziRicevute?: string;
  rimborso0?: string;
  anticipoRicevuto?: string;
  anticipoAnnoMandato?: number | null;
  anticipoNumeroMandato?: number | null;
  anticipoImporto?: number | null;
  cdsSpesa?: string | null;
  uoSpesa?: string | null;
  cdrSpesa?: string | null;
  gae?: string | null;
  voce?: string | null;
  pgProgetto?: number | null;
  modulo?: string | null;
  cdsCompetenza?: string | null;
  uoCompetenza?: string | null;
  esercizioOriginaleObbligazione?: number | null;
  pgObbligazione?: number | null;
  cup?: string | null;
  presidente?: string;
  utilizzoTaxi?: string;
  noteUtilizzoTaxiNoleggio?: string;
  totaleRimborsoComplessivo?: number | null;
  totaleRimborsoSenzaAnticipi?: number | null;
  validaAmm?: string;
  uoContrAmm?: string | null;
  cdCdsSigla?: string | null;
  inquadramento?: number | null;
  cdTipoRapporto?: string | null;
  daValidazione?: string;
  [altro: string]: unknown;
}

/** Variante di salvataggio: i parametri confirm e daValidazione indicano la variante richiesta. */
/** Campi del rimborso scritti a mano nella pagina: con i signal forms sono sempre presenti nel modello. */
const CAMPI_TESTO = ['destinazione', 'oggetto', 'cup', 'noteSegreteria', 'noteUtilizzoTaxiNoleggio', 'noteRespingi'] as const;
const CAMPI_NUMERO = ['altreSpeseAntImporto', 'speseTerziImporto', 'esercizioOriginaleObbligazione', 'pgObbligazione'] as const;

/** Rimborso come lo modifica il form della pagina: testi vuoti invece che assenti, numeri null invece che assenti. */
export type RimborsoForm = Rimborso & Record<(typeof CAMPI_TESTO)[number], string> & Record<(typeof CAMPI_NUMERO)[number], number | null>;

/** Porta un rimborso nella forma del form (un testo null diventa vuoto, un numero assente diventa null). */
export function rimborsoForm(r: Rimborso): RimborsoForm {
  const f = { ...r } as Record<string, unknown>;
  for (const c of CAMPI_TESTO) f[c] = r[c] ?? '';
  for (const c of CAMPI_NUMERO) f[c] = r[c] ?? null;
  return f as RimborsoForm;
}

/** Testi lasciati vuoti nel form: al server arrivano come non compilati (null). */
function corpo(rimborso: Rimborso): Rimborso {
  const c: Rimborso = { ...rimborso };
  for (const k of CAMPI_TESTO) if (c[k] === '') c[k] = null as never;
  return c;
}

export type AzioneRimborso = 'modify' | 'confirm' | 'confirm_validate' | 'return_sender' | 'finalize';

const PARAMETRI: Record<AzioneRimborso, Record<string, string | boolean> | undefined> = {
  modify: undefined,
  confirm: { confirm: true, daValidazione: 'N' },
  confirm_validate: { confirm: true, daValidazione: 'S' },
  return_sender: { confirm: false, daValidazione: 'R' },
  finalize: { confirm: false, daValidazione: 'D' },
};

/** Allegato dell'annullamento del rimborso. */
export interface AllegatoAnnullamento {
  id: number;
  nomeFile: string;
}

/** Anticipo dell'ordine con i dati del mandato salvati dal validatore (api/rest/ordineMissione/anticipo/get). */
export interface AnticipoOrdine {
  id?: number;
  statoMandato?: string;
  modpag?: string | null;
  tipoPagamento?: string | null;
  pgBanca?: number | null;
  iban?: string | null;
  anticipoRicevuto?: string | null;
  anticipoAnnoMandato?: number | null;
  anticipoNumeroMandato?: number | null;
  anticipoImporto?: number | null;
}

/**
 * REST del rimborso di missione: salvataggio, ricerca per id e ordini da rimborsare.
 */
@Injectable({ providedIn: 'root' })
export class RimborsoMissioneService {
  private readonly http = inject(HttpClient);

  get(id: number | string): Observable<Rimborso | null> {
    return this.http.get<Rimborso | null>('api/rest/rimborsoMissione/getById', { params: { id } });
  }

  /** Solo l'inserimento converte la data di inserimento (transformRequest dell'azione 'add'). */
  add(rimborso: Rimborso): Observable<Rimborso> {
    return this.http.post<Rimborso>('api/rest/rimborsoMissione', { ...corpo(rimborso), dataInserimento: dataPerServer(rimborso.dataInserimento) });
  }

  /** modify, confirm, confirm_validate, return_sender, finalize: PUT del rimborso con parametri diversi. */
  salva(azione: AzioneRimborso, rimborso: Rimborso): Observable<Rimborso> {
    return this.http.put<Rimborso>('api/rest/rimborsoMissione', corpo(rimborso), { params: PARAMETRI[azione] });
  }

  elimina(id: number): Observable<unknown> {
    return this.http.delete(`api/rest/rimborsoMissione/${id}`);
  }

  /** Ordini del dipendente ancora da rimborsare. */
  daRimborsare(user: string, giaRimborsato: string): Observable<Ordine[]> {
    return this.http.get<Ordine[]>('api/rest/ordiniMissione/listDaRimborsare', { params: { user, giaRimborsato } });
  }

  anticipoOrdine(idMissione: number): Observable<AnticipoOrdine | null> {
    return this.http.get<AnticipoOrdine | null>('api/rest/ordineMissione/anticipo/get', { params: { idMissione } });
  }

  allegatiAnnullamento(idRimborso: number): Observable<AllegatoAnnullamento[] | null> {
    return this.http.get<AllegatoAnnullamento[] | null>(`api/rest/annullamentoRimborsoMissione/viewAttachmentsFromRimborso/${idRimborso}`);
  }
}
