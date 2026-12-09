import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

/** Dati comuni di ordine e rimborso mostrati in sola lettura nelle pagine di annullamento. */
export interface Missione {
  id: number;
  anno?: number;
  numero?: number;
  dataInserimento?: string;
  uid?: string;
  oggetto?: string;
  destinazione?: string;
  tipoMissione?: string;
  trattamento?: string;
  nazione?: number | string;
  dataInizioMissione?: string;
  dataFineMissione?: string;
  obbligoRientro?: string;
  note?: string;
  cdsSpesa?: string;
  uoSpesa?: string;
  cdrSpesa?: string;
  pgProgetto?: number | string;
  gae?: string;
  voce?: string;
  esercizioOriginaleObbligazione?: number;
  pgObbligazione?: number;
  cup?: string;
  missioneGratuita?: string;
  cdsCompetenza?: string;
  uoCompetenza?: string;
  utilizzoTaxi?: string;
  utilizzoAutoPropria?: string;
  utilizzoAutoNoleggio?: string;
  richiestaAnticipo?: string;
  noteUtilizzoTaxiNoleggio?: string;
  comuneResidenzaRich?: string;
  indirizzoResidenzaRich?: string;
  domicilioFiscaleRich?: string;
  datoreLavoroRich?: string;
  contrattoRich?: string;
  qualificaRich?: string;
  livelloRich?: string;
  [key: string]: unknown;
}

export interface RimborsoDaAnnullare extends Missione {
  ordineMissione?: Missione;
  modpag?: string;
  tipoPagamento?: string;
  pgBanca?: number;
  iban?: string;
  cdTerzoSigla?: number;
  anticipoRicevuto?: string;
  anticipoAnnoMandato?: number;
  anticipoNumeroMandato?: number;
  anticipoImporto?: number;
}

/** Stati del documento e del flusso di approvazione (come li restituisce il backend). */
export interface DocumentoFlusso {
  id?: number;
  anno?: number;
  numero?: number;
  dataInserimento?: string | Date;
  uid?: string;
  stato?: string;
  decodeStato?: string;
  statoFlusso?: string;
  decodeStatoFlusso?: string;
  commentoFlusso?: string;
  motivoAnnullamento?: string;
  [key: string]: unknown;
}

export interface AnnullamentoOrdine extends DocumentoFlusso {
  idOrdineMissione?: number;
  ordineMissione?: Missione;
  consentiRimborso?: string;
}

export interface AnnullamentoRimborso extends DocumentoFlusso {
  idRimborsoMissione?: number;
  rimborsoMissione?: RimborsoDaAnnullare;
  isUoDaValidare?: string;
}

/** Mandato dell'anticipo collegato all'ordine (api/rest/ordineMissione/anticipo/get). */
export interface MandatoAnticipo {
  id?: number;
  modpag?: string;
  iban?: string;
  anticipoRicevuto?: string;
  anticipoAnnoMandato?: number;
  anticipoNumeroMandato?: number;
  anticipoImporto?: number;
  statoMandato?: string;
}

export interface Allegato {
  id: string;
  nomeFile: string;
}

export type TipoAnnullamento = 'ordine' | 'rimborso';

const BASE: Record<TipoAnnullamento, string> = {
  ordine: 'api/rest/annullamentoOrdineMissione',
  rimborso: 'api/rest/annullamentoRimborsoMissione',
};

/** Data senza ora nel formato del backend (DateUtils.convertLocalDateToServer: aaaa-mm-gg). */
export function dataLocale(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  if (typeof d === 'string') return d.slice(0, 10);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Chiamate REST di AnnullamentoOrdineMissioneResource e AnnullamentoRimborsoMissioneResource.
 */
@Injectable({ providedIn: 'root' })
export class AnnullamentiService {
  private readonly http = inject(HttpClient);

  ordiniDaAnnullare(user: string): Observable<Missione[]> {
    return this.http
      .get<Missione[] | null>('api/rest/ordiniMissione/listDaAnnullare', { params: { user } })
      .pipe(map((r) => r ?? []));
  }

  rimborsiDaAnnullare(user: string): Observable<RimborsoDaAnnullare[]> {
    return this.http
      .get<RimborsoDaAnnullare[] | null>('api/rest/rimborsoMissione/listToBeDeleted', { params: { user } })
      .pipe(map((r) => r ?? []));
  }

  get<T extends DocumentoFlusso>(tipo: TipoAnnullamento, id: number | string): Observable<T> {
    return this.http.get<T>(`${BASE[tipo]}/getById`, { params: { id } });
  }

  /** Nuovo annullamento in bozza: la data di inserimento va al server senza ora. */
  add<T extends DocumentoFlusso>(tipo: TipoAnnullamento, a: T): Observable<T> {
    return this.http.post<T>(BASE[tipo], { ...a, dataInserimento: dataLocale(a.dataInserimento) });
  }

  modify<T extends DocumentoFlusso>(tipo: TipoAnnullamento, a: T): Observable<T> {
    return this.http.put<T>(BASE[tipo], a);
  }

  /**
   * Conferma e invio al flusso. daValidazione: 'N' dal richiedente, 'S' dall'utente che valida la UO,
   * 'R' per respingere al mittente (in quel caso confirm=false).
   */
  invia<T extends DocumentoFlusso>(tipo: TipoAnnullamento, a: T, daValidazione: 'N' | 'S' | 'R'): Observable<T> {
    const params = new HttpParams().set('confirm', String(daValidazione !== 'R')).set('daValidazione', daValidazione);
    const body = daValidazione === 'R' ? { ...a, dataInserimento: dataLocale(a.dataInserimento) } : a;
    return this.http.put<T>(BASE[tipo], body, { params });
  }

  delete(tipo: TipoAnnullamento, id: number): Observable<unknown> {
    return this.http.delete(`${BASE[tipo]}/${id}`);
  }

  mandatoAnticipo(idOrdine: number): Observable<MandatoAnticipo | null> {
    return this.http
      .get<MandatoAnticipo | null>('api/rest/ordineMissione/anticipo/get', { params: { idMissione: idOrdine } })
      .pipe(map((m) => (m && m.id ? m : null)));
  }

  allegatiRimborso(idAnnullamento: number): Observable<Allegato[]> {
    return this.http
      .get<Allegato[] | null>(`${BASE.rimborso}/viewAttachments/${idAnnullamento}`)
      .pipe(map((r) => r ?? []));
  }

  eliminaAllegatoRimborso(idAllegato: string, idAnnullamento: number): Observable<unknown> {
    return this.http.get(`${BASE.rimborso}/deleteAttachment/${idAllegato}/${idAnnullamento}`);
  }

  caricaAllegatoRimborso(idAnnullamento: number, file: File, token: string | undefined): Observable<Allegato> {
    const form = new FormData();
    form.append('file', file, file.name);
    let params = new HttpParams().set('idAnnullamentoRimborsoMissione', idAnnullamento);
    if (token) params = params.set('token', token);
    return this.http.post<Allegato>('api/rest/public/annullamentoRimborsoMissione/uploadAllegati', form, { params });
  }
}
