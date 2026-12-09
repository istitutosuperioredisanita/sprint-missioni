import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Ordine di missione come lo scambia il backend (OrdineMissione.java): solo i campi usati dalla pagina sono tipizzati. */
export interface Ordine {
  id?: number;
  anno?: number;
  numero?: number;
  dataInserimento?: string | Date | null;
  dataInizioMissione?: string | Date | null;
  dataFineMissione?: string | Date | null;
  stato?: string;
  statoFlusso?: string;
  decodeStato?: string;
  translateStatoFlusso?: string;
  commentoFlusso?: string;
  uid?: string;
  tipoMissione?: string;
  trattamento?: string | null;
  nazione?: number | null;
  priorita?: string;
  destinazione?: string;
  oggetto?: string;
  note?: string;
  noteSegreteria?: string;
  noteRespingi?: string;
  decodeStatoFlusso?: string;
  partenzaDa?: string;
  partenzaDaAltro?: string | null;
  distanzaDallaSede?: number | null;
  obbligoRientro?: string;
  cdsSpesa?: string | null;
  uoSpesa?: string | null;
  cdrSpesa?: string | null;
  gae?: string | null;
  voce?: string | null;
  fondi?: string;
  esercizioOriginaleObbligazione?: number | null;
  pgObbligazione?: number | null;
  importoPresunto?: number | null;
  missioneGratuita?: string;
  cup?: string | null;
  presidente?: string;
  cdsCompetenza?: string | null;
  uoCompetenza?: string | null;
  pgProgetto?: number | null;
  modulo?: string | null;
  responsabileGruppo?: string | null;
  daValidazione?: string;
  utilizzoAutoNoleggio?: string;
  utilizzoAutoPropria?: string;
  utilizzoTaxi?: string;
  richiestaAnticipo?: string;
  noteUtilizzoTaxiNoleggio?: string;
  totaleSpesePresComplessivo?: number | null;
  statoFlussoApprovato?: boolean;
  [altro: string]: unknown;
}

/** Campi dell'ordine scritti a mano nella pagina: con i signal forms sono sempre presenti nel modello. */
const CAMPI_TESTO = ['destinazione', 'oggetto', 'partenzaDaAltro', 'note', 'noteSegreteria', 'noteRespingi', 'cup'] as const;
const CAMPI_NUMERO = ['distanzaDallaSede', 'esercizioOriginaleObbligazione', 'pgObbligazione', 'importoPresunto'] as const;

/** Ordine come lo modifica il form della pagina: testi vuoti invece che assenti, numeri null invece che assenti. */
export type OrdineForm = Ordine & Record<(typeof CAMPI_TESTO)[number], string> & Record<(typeof CAMPI_NUMERO)[number], number | null>;

/** Porta un ordine nella forma del form (un testo null diventa vuoto, un numero assente diventa null). */
export function ordineForm(o: Ordine): OrdineForm {
  const f = { ...o } as Record<string, unknown>;
  for (const c of CAMPI_TESTO) f[c] = o[c] ?? '';
  for (const c of CAMPI_NUMERO) f[c] = o[c] ?? null;
  return f as OrdineForm;
}

/** Variante di salvataggio: i parametri confirm e daValidazione indicano la variante richiesta. */
export type AzioneOrdine = 'modify' | 'confirm' | 'confirm_validate' | 'send_to_manager' | 'return_sender' | 'finalize';

const PARAMETRI: Record<AzioneOrdine, Record<string, string | boolean> | undefined> = {
  modify: undefined,
  confirm: { confirm: true, daValidazione: 'N' },
  confirm_validate: { confirm: true, daValidazione: 'S' },
  send_to_manager: { confirm: false, daValidazione: 'M' },
  return_sender: { confirm: false, daValidazione: 'R' },
  finalize: { confirm: false, daValidazione: 'D' },
};

/** Data nel formato del server (DateUtils.convertLocalDateToServer: dd/MM/yyyy). */
export function dataPerServer(d: string | Date | number[] | null | undefined): string | null {
  if (!d) return null;
  const p = (n: number) => String(n).padStart(2, '0');
  if (d instanceof Date) return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
  if (Array.isArray(d)) return `${p(d[2])}/${p(d[1])}/${d[0]}`;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  return iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : d;
}

/** Elemento della cronologia di un ordine respinto (MissioniRespinte.findHistoryMissioniRespinte). */
export interface StoriaOrdine {
  dataInserimento?: string;
  translateStatoFlusso?: string;
  uidInsert?: string;
  motivoRespingi?: string;
}

/** Anticipo dell'ordine con i dati del mandato (api/rest/ordineMissione/anticipo). */
export interface AnticipoMandato {
  id?: number;
  modpag?: string | null;
  pgBanca?: number | null;
  iban?: string | null;
  tipoPagamento?: string | null;
  anticipoRicevuto?: string;
  anticipoAnnoMandato?: number | null;
  anticipoNumeroMandato?: number | null;
  anticipoImporto?: number | null;
  statoMandato?: string;
  [altro: string]: unknown;
}

/**
 * REST dell'ordine di missione: salvataggio, ricerca per id, missioni da duplicare, dati della UO,
 * dati dell'istituto e cronologia dei respingimenti.
 */
@Injectable({ providedIn: 'root' })
export class OrdineMissioneService {
  private readonly http = inject(HttpClient);

  get(id: number | string): Observable<Ordine | null> {
    return this.http.get<Ordine | null>('api/rest/ordineMissione/getById', { params: { id } });
  }

  add(ordine: Ordine): Observable<Ordine> {
    return this.http.post<Ordine>('api/rest/ordineMissione', this.corpo(ordine));
  }

  /** modify, confirm, confirm_validate, send_to_manager, return_sender, finalize: PUT con parametri diversi. */
  salva(azione: AzioneOrdine, ordine: Ordine): Observable<Ordine> {
    return this.http.put<Ordine>('api/rest/ordineMissione', this.corpo(ordine), { params: PARAMETRI[azione] });
  }

  elimina(id: number): Observable<unknown> {
    return this.http.delete(`api/rest/ordineMissione/${id}`);
  }

  /** Corpo della richiesta: data nel formato del server e testi lasciati vuoti inviati come non compilati (null). */
  private corpo(ordine: Ordine): Ordine {
    const c: Ordine = { ...ordine, dataInserimento: dataPerServer(ordine.dataInserimento) };
    for (const k of CAMPI_TESTO) if (c[k] === '') c[k] = null as never;
    return c;
  }

  daDuplicare(login: string): Observable<Ordine[]> {
    return this.http.get<Ordine[]>('api/rest/ordiniMissione/listDaDuplicare', { params: { user: login } });
  }

  /** Dati della UO: ordine_da_validare = 'S' se gli ordini della UO vanno validati. */
  datiUo(uo: string): Observable<{ ordine_da_validare?: string }> {
    return this.http.get<{ ordine_da_validare?: string }>('api/rest/datiUO', { params: { uo } });
  }

  datiIstituto(istituto: string, anno: number): Observable<{ gestioneRespModulo?: string | null }> {
    return this.http.get<{ gestioneRespModulo?: string | null }>('api/rest/datiIstituto', { params: { istituto, anno } });
  }

  cronologia(idMissione: number, tipoMissione: 'OR' | 'RI' = 'OR'): Observable<StoriaOrdine[] | null> {
    return this.http.get<StoriaOrdine[] | null>('api/rest/missioniRespinte/history', { params: { tipoMissione, idMissione } });
  }

  anticipo(idMissione: number): Observable<AnticipoMandato | null> {
    return this.http.get<AnticipoMandato | null>('api/rest/ordineMissione/anticipo/get', { params: { idMissione } });
  }

  salvaMandato(anticipo: AnticipoMandato): Observable<AnticipoMandato> {
    return this.http.put<AnticipoMandato>('api/rest/ordineMissione/anticipo/mandato', anticipo, { params: { definitivo: true } });
  }

  stampa(idMissione: number): Observable<unknown> {
    return this.http.get('api/rest/ordineMissione/print/json', { params: { idMissione } });
  }
}
