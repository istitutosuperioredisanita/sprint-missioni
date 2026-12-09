import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

/** Documento (ordine o rimborso) come lo restituiscono gli elenchi listToValidate. */
export interface DocumentoHome {
  id: number;
  anno?: number;
  numero?: number;
  dataInserimento?: string;
  uid?: string;
  uoRich?: string;
  destinazione?: string;
  oggetto?: string;
  dataInizioMissione?: string;
  dataFineMissione?: string;
  responsabileGruppo?: string;
  decodeStatoFlusso?: string;
  translateStatoFlusso?: string;
  commentFlows?: string;
  /** Codice che indica in quale riquadro della home va il documento (D, R, C, A, N, V, VA, F, M). */
  statoFlussoRitornoHome?: string;
  [key: string]: unknown;
}

/** Annullamento di ordine o di rimborso: i dati della missione sono nel documento collegato. */
export interface AnnullamentoHome extends DocumentoHome {
  ordineMissione?: DocumentoHome;
  rimborsoMissione?: DocumentoHome;
}

/** Parametro uoRich: null/undefined viene omesso. */
function uoRich(uo: string | null): HttpParams {
  return uo ? new HttpParams().set('uoRich', uo) : new HttpParams();
}

/**
 * Chiamate REST della home: messaggio dell'amministratore, note di rilascio ed elenchi
 * di ordini, rimborsi e annullamenti da validare.
 */
@Injectable({ providedIn: 'root' })
export class HomeService {
  private readonly http = inject(HttpClient);

  /** Messaggio dell'amministratore (api/rest/config/message): testo semplice o stringa JSON. */
  messaggio(): Observable<string | null> {
    return this.http.get('api/rest/config/message', { responseType: 'text' }).pipe(map(testoMessaggio));
  }

  releaseNotes(): Observable<string> {
    return this.http.get('api/rest/config/releaseNotes', { responseType: 'text' });
  }

  annullamentiOrdiniDaValidare(uo: string | null): Observable<AnnullamentoHome[] | null> {
    return this.http.get<AnnullamentoHome[] | null>('api/rest/annullamentoOrdineMissione/listToValidate', { params: uoRich(uo) });
  }

  ordiniDaValidare(uo: string | null): Observable<DocumentoHome[] | null> {
    return this.http.get<DocumentoHome[] | null>('api/rest/ordiniMissione/listToValidate', { params: uoRich(uo) });
  }

  rimborsiDaValidare(uo: string | null): Observable<DocumentoHome[] | null> {
    return this.http.get<DocumentoHome[] | null>('api/rest/rimborsoMissione/listToValidate', { params: uoRich(uo) });
  }

  annullamentiRimborsiDaValidare(uo: string | null): Observable<AnnullamentoHome[] | null> {
    return this.http.get<AnnullamentoHome[] | null>('api/rest/annullamentoRimborsoMissione/listToValidate', { params: uoRich(uo) });
  }
}

/** Data dell'ultima release: prima intestazione "## VERSIONE x del gg/mm/aaaa" delle news. */
export function dataRelease(note: string | null | undefined): string | undefined {
  return (/## VERSIONE \S+ del (\d{2}\/\d{2}\/\d{4})/.exec(note ?? '') || [])[1];
}

function testoMessaggio(body: string | null): string | null {
  if (!body) return null;
  const t = body.trim();
  if (t.startsWith('"')) {
    try {
      return JSON.parse(t) as string;
    } catch {
      return body;
    }
  }
  return body;
}
