import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';

import { APP_FOR_REST, COSTANTI, SIGLA_REST, URL_REST } from '../costanti/costanti';
import { formattaData } from '../date/date-utils.service';
import { limitaConcorrenza } from '../http/limita-concorrenza';
import { UiService } from '../ui/ui.service';
import {
  BancaTerzo, InquadramentoSigla, MandatoMissione, ModalitaPagamento, RimborsoKm, TipoPasto, TipoSpesa, UnitaOrganizzativa,
} from '../modelli/modelli';
import { MINIMO_CARATTERI_RICERCA, corrisponde, normalizzaTesto } from './testo';
import { ElencoSigla, PersonaSiper, RiferimentiMissioneSigla, MandatoSigla, RispostaProxy, TerzoPerCompenso, TerzoSigla, UtenteLavoro, VoceSigla } from './tipi-proxy';

export type { ElencoSigla, MandatoSigla, PersonaSiper, RispostaProxy, TerzoPerCompenso, TerzoSigla, UtenteLavoro, VoceSigla } from './tipi-proxy';

interface Clausola {
  condition: 'AND';
  fieldName: string;
  operator: string;
  fieldValue?: unknown;
}

/**
 * Dati di SIPER (dipendenti, UO) e ricerche di SIGLA tramite il proxy del backend,
 * con cache delle risposte; le risposte hanno il formato { data }.
 */
@Injectable({ providedIn: 'root' })
export class ProxyService {
  private readonly http = inject(HttpClient);
  private readonly ui = inject(UiService);

  // periodo per i dati del terzo per compenso, calcolato all'avvio
  private readonly today = new Date();
  private readonly dataA = this.today;
  private readonly dataDa = this.calcoloDataDa();

  // Cache per velocizzare la scelta del dipendente:
  // - dati SIGLA del terzo per codice fiscale e periodo (richieste contemporanee uguali condividono la stessa chiamata);
  // - elenco finale dei dipendenti di una UO, valido CACHE_PERSONE_MS: in memoria e anche nella sessione del
  //   browser, cosi' dopo un aggiornamento della pagina (F5) o in una nuova scheda non si rifanno tutte le chiamate.
  private static readonly CACHE_PERSONE_MS = 10 * 60 * 1000;
  private static readonly CHIAVE_CACHE_PERSONE = 'missioni-cache-persone|';
  private readonly cacheTerzi: Record<string, Promise<ElencoSigla<TerzoPerCompenso>>> = {};
  private readonly cachePersone: Record<string, { scadenza: number; promise: Promise<PersonaSiper[]> }> = {};
  // Ricerca per testo dei dipendenti di una UO (cercaPersone): risultati recenti e direttore di ogni UO.
  private readonly cacheRicerche: Record<string, { scadenza: number; promise: Promise<PersonaSiper[]> }> = {};
  private readonly cacheDirettori: Record<string, Promise<PersonaSiper | null>> = {};
  // Il terzo per compenso si chiede per ogni dipendente della UO (anche centinaia di chiamate): al massimo 4 alla
  // volta, cosi' le altre richieste della pagina (es. "Cerca") non restano in coda dietro a tutte queste.
  private readonly codaTerzi = limitaConcorrenza(4);

  readonly valueTipiMissione = [
    { tipo: 'Italia', value: 'I' },
    { tipo: 'Estera', value: 'E' },
  ];
  readonly valueStatoOrdineMissione = [
    { stato: 'Tutti', value: 'T' },
    { stato: 'Da Rimborsare', value: 'N' },
    { stato: 'Gia Rimborsati', value: 'R' },
  ];
  readonly valueLuoghiDiPartenza = [
    { partenza: 'Sede di Lavoro', value: 'S' },
    { partenza: 'Residenza/Domicilio Fiscale', value: 'R' },
    { partenza: 'Altro', value: 'A' },
  ];
  readonly valuePriorita = [
    { priorita: 'Critica', value: '5' },
    { priorita: 'Importante', value: '3' },
    { priorita: 'Media', value: '1' },
  ];
  readonly valueFiltroStati = [
    { stato: 'Tutti', value: 'T' },
    { stato: 'Da annullare', value: 'DA ANN' },
    { stato: 'Da inviare alla firma', value: 'DA INV' },
    { stato: 'Da confermare', value: 'DA CONF' },
    { stato: 'Da approvare', value: 'DA APP' },
  ];
  readonly valueFiltroStatiRimb = [
    { stato: 'Tutti', value: 'T' },
    { stato: 'Da annullare', value: 'DA ANN' },
    { stato: 'Da inviare alla firma', value: 'DA INV' },
    { stato: 'Da confermare', value: 'DA CONF' },
    { stato: 'Da approvare', value: 'DA APP' },
  ];
  readonly valueTrattamenti = [
    { trattamento: 'Rimborso Documentato', value: 'R' },
    { trattamento: 'Trattamento Alternativo di Missione', value: 'T' },
  ];
  readonly valueFondi = [
    { fondo: 'Competenza', value: 'C' },
    { fondo: 'Residuo', value: 'R' },
  ];
  readonly valueObblighiRientro = [
    { rientro: 'Sì', value: 'S' },
    { rientro: 'No', value: 'N' },
  ];

  private calcoloDataDa(): Date {
    const meseAttuale = this.today.getMonth();
    if (meseAttuale === 0) {
      return new Date(this.today.getFullYear() - 1, 10, 1);
    } else if (meseAttuale === 1) {
      return new Date(this.today.getFullYear() - 1, 8, 1);
    }
    return new Date(this.today.getFullYear() - 1, meseAttuale, 1);
  }

  /** Corpo della risposta in { data }; in errore la promessa e' rifiutata con l'HttpErrorResponse. */
  private risposta<T>(chiamata: Observable<T>): Promise<RispostaProxy<T>> {
    return firstValueFrom(chiamata).then((data) => ({ data }));
  }

  /** Ricerca SIGLA tramite il proxy: POST api/proxy/SIGLA/?proxyURL=... */
  private sigla<T = VoceSigla>(proxyURL: string, clauses: Clausola[], orderBy?: { name: string; type: string }[]): Promise<ElencoSigla<T>> {
    const body: Record<string, unknown> = { activePage: 0, maxItemsPerPage: COSTANTI.DEFAULT_VALUE_MAX_ITEM_FOR_PAGE_SIGLA_REST };
    if (orderBy) {
      body['orderBy'] = orderBy;
    }
    body['clauses'] = clauses;
    return this.risposta(this.http.post<{ elements?: T[] } | null>(`${URL_REST.STANDARD}${APP_FOR_REST.SIGLA}/`, body, { params: { proxyURL } }));
  }

  getUos(anno: number, cds: string | null | undefined, _uoRich?: string): Promise<ElencoSigla<UnitaOrganizzativa>> {
    // si usa l'elenco nell'ordine restituito dal server
    const clauses: Clausola[] = cds
      ? [
          { condition: 'AND', fieldName: 'cd_unita_padre', operator: '=', fieldValue: cds },
          { condition: 'AND', fieldName: 'esercizio_fine', operator: '>=', fieldValue: anno },
        ]
      : [{ condition: 'AND', fieldName: 'esercizio_fine', operator: '>=', fieldValue: anno }];
    return this.sigla(SIGLA_REST.UO, clauses, [{ name: 'cd_unita_organizzativa', type: 'ASC' }]);
  }

  buildUoSiglaFromUoSiper(codice: string): string {
    return codice.substring(0, 3) + '.' + codice.substring(3, 6);
  }

  buildUoRichiedenteSiglaFromUoSiper(account: { codice_uo?: string | null }): string {
    if (account.codice_uo) {
      return this.buildUoSiglaFromUoSiper(account.codice_uo);
    }
    return '';
  }

  /** Dati del dipendente (api/account-info) completati con quelli del terzo per compenso di SIGLA. */
  getPerson(username: string): Promise<UtenteLavoro | null> {
    return firstValueFrom(this.http.get<PersonaSiper | null>('api/account-info?username=' + username)).then((persona) => {
      if (persona) {
        return this.getTerzoPerCompenso(persona.codice_fiscale!, this.dataDa, this.dataA).then((terzo) => {
          if (terzo && terzo.data && terzo.data.elements && terzo.data.elements.length > 0) {
            const terzoPerCompenso = terzo.data.elements[0];
            if (terzoPerCompenso.ti_dipendente_altro == 'A') {
              persona.matricola = '';
              persona.profilo = terzoPerCompenso.ds_tipo_rapporto;
              persona.comune_residenza = terzoPerCompenso.ds_comune_fiscale;
            }
          } else {
            this.ui.error('Errore recupero dati per il codice fiscale ' + persona.codice_fiscale);
          }
          return this.buildPerson(persona);
        });
      }
      // persona non trovata (prima si restituiva [], che per i chiamanti era un valore "vero")
      return null;
    });
  }

  getPersons(uo: string, soloDipendenti?: boolean): Promise<PersonaSiper[]> {
    return this.getPersonsForCds(null, uo, soloDipendenti, true);
  }

  /** Dipendenti di una UO (o di un CdS) con il direttore, senza duplicati, con la cache di CACHE_PERSONE_MS. */
  getPersonsForCds(cds: string | null | undefined, uo: string, soloDipendenti?: boolean, dipendentiCessati?: boolean): Promise<PersonaSiper[]> {
    const chiave = (cds ? 'cds' : 'uo') + '|' + uo + '|' + !!soloDipendenti + '|' + !!dipendentiCessati;
    const inCache = this.cachePersone[chiave] ?? this.leggiCachePersone(chiave);
    if (inCache && inCache.scadenza > new Date().getTime()) {
      // copia: i chiamanti possono modificare le persone restituite
      return inCache.promise.then((lista) => structuredClone(lista));
    }
    const promise = this.caricaPersonsForCdsUo(cds, uo, soloDipendenti, dipendentiCessati);
    const scadenza = new Date().getTime() + ProxyService.CACHE_PERSONE_MS;
    this.cachePersone[chiave] = { scadenza, promise };
    promise.then(
      (lista) => {
        if (!Array.isArray(lista)) {
          delete this.cachePersone[chiave];
        } else {
          this.salvaCachePersone(chiave, scadenza, lista);
        }
      },
      () => {
        delete this.cachePersone[chiave];
      },
    );
    return promise.then((lista) => structuredClone(lista));
  }

  /**
   * Chiede al server di caricare in anticipo l'elenco dei dipendenti della UO (le UO grandi impiegano diversi secondi
   * la prima volta): si chiama appena si sceglie la UO, mentre l'utente scrive, e non si aspetta il risultato.
   * Insieme si chiede il direttore, che entra nelle ricerche.
   */
  precaricaPersone(uo: string): Promise<void> {
    const uoSiper = uo.replace('.', '');
    void this.direttoreDellaUo(uo);
    return firstValueFrom(this.http.get('api/rest/cercaPersone', { params: { uo: uoSiper } })).then(
      () => undefined,
      () => undefined,
    );
  }

  /**
   * Cerca i dipendenti di una UO per testo (cognome, nome, uid o matricola; gia' dalla prima lettera)
   * e restituisce al massimo 30 persone, gia' controllate su SIGLA come in getPersons (niente cessati, duplicati
   * tolti). Il server risponde dall'elenco in memoria: non si scarica l'elenco intero della UO.
   */
  cercaPersone(uo: string, testo: string): Promise<PersonaSiper[]> {
    const ricerca = normalizzaTesto(testo);
    if (ricerca.length < MINIMO_CARATTERI_RICERCA) {
      return Promise.resolve([]);
    }
    const chiave = uo + '|' + ricerca;
    const inCache = this.cacheRicerche[chiave];
    if (inCache && inCache.scadenza > new Date().getTime()) {
      return inCache.promise.then((lista) => structuredClone(lista));
    }
    const uoSiper = uo.replace('.', '');
    const promise = firstValueFrom(this.http.get<PersonaSiper[] | null>('api/rest/cercaPersone', { params: { uo: uoSiper, q: ricerca } })).then((trovate) =>
      this.direttoreDellaUo(uo).then((direttore) => {
        const lista = [...(trovate ?? [])];
        if (direttore && corrisponde(direttore, ricerca) && !lista.some((p) => p.uid === direttore.uid)) {
          lista.push(direttore);
        }
        return this.filtraPersone(lista);
      }),
    );
    this.cacheRicerche[chiave] = { scadenza: new Date().getTime() + ProxyService.CACHE_PERSONE_MS, promise };
    // in errore la ricerca si ripete alla richiesta successiva
    promise.catch(() => {
      delete this.cacheRicerche[chiave];
    });
    return promise.then((lista) => structuredClone(lista));
  }

  /** Direttore della UO, chiesto una sola volta (in errore o senza direttore: null). */
  private direttoreDellaUo(uo: string): Promise<PersonaSiper | null> {
    let promise = this.cacheDirettori[uo];
    if (!promise) {
      promise = this.getDirettore(uo).then((risposta) => (risposta && risposta.data) || null);
      this.cacheDirettori[uo] = promise;
    }
    return promise;
  }

  /** Elenco dei dipendenti salvato nella sessione del browser, se non scaduto. */
  private leggiCachePersone(chiave: string): { scadenza: number; promise: Promise<PersonaSiper[]> } | undefined {
    try {
      const testo = sessionStorage.getItem(ProxyService.CHIAVE_CACHE_PERSONE + chiave);
      if (!testo) return undefined;
      const salvato = JSON.parse(testo) as { scadenza: number; lista: PersonaSiper[] };
      if (!salvato || !Array.isArray(salvato.lista) || !(salvato.scadenza > new Date().getTime())) {
        sessionStorage.removeItem(ProxyService.CHIAVE_CACHE_PERSONE + chiave);
        return undefined;
      }
      const voce = { scadenza: salvato.scadenza, promise: Promise.resolve(salvato.lista) };
      this.cachePersone[chiave] = voce;
      return voce;
    } catch {
      return undefined;
    }
  }

  private salvaCachePersone(chiave: string, scadenza: number, lista: PersonaSiper[]): void {
    try {
      sessionStorage.setItem(ProxyService.CHIAVE_CACHE_PERSONE + chiave, JSON.stringify({ scadenza, lista }));
    } catch {
      // sessione del browser piena o non disponibile: resta la cache in memoria
    }
  }

  private caricaPersonsForCdsUo(cds: string | null | undefined, uo: string, soloDipendenti?: boolean, dipendentiCessati?: boolean): Promise<PersonaSiper[]> {
    const uoSiper = uo.replace('.', '');
    const persone = cds
      ? this.http.get<PersonaSiper[] | null>('api/rest/personForCds', { params: { cds: uoSiper } })
      : this.http.get<PersonaSiper[] | null>('api/rest/personForUo', { params: { uo: uoSiper } });
    // il direttore si chiede insieme alle persone, non dopo (getDirettore non fallisce mai: in errore restituisce "")
    const direttorePromise = this.getDirettore(uo);
    return firstValueFrom(persone).then((listaPersons) => {
      if (!listaPersons || listaPersons.length === 0) {
        return [];
      }
      return direttorePromise.then((result1) => {
        if (result1 && result1.data) {
          const direttore = result1.data;
          if (!listaPersons.some((p) => p.uid == direttore.uid)) {
            listaPersons.push(direttore);
          }
        }
        return this.filtraPersone(listaPersons, soloDipendenti, dipendentiCessati);
      });
    });
  }

  /**
   * Toglie i duplicati (stesso codice fiscale con piu' uid) e, se serve, controlla ogni persona su SIGLA
   * (terzo per compenso): esclude i cessati e completa i collaboratori.
   */
  private filtraPersone(listaPersons: PersonaSiper[], soloDipendenti?: boolean, dipendentiCessati?: boolean): Promise<PersonaSiper[]> {
    const listaPersone: PersonaSiper[] = [];
    const listaDuplicati: PersonaSiper[] = [];
    for (const persona of listaPersons) {
      const trovatoDuplicato = listaPersons.some((p) => persona.codice_fiscale == p.codice_fiscale && persona.uid !== p.uid);
      if (!trovatoDuplicato) {
        listaPersone.push(persona);
      } else if (!listaDuplicati.some((d) => persona.codice_fiscale == d.codice_fiscale)) {
        listaPersone.push(persona);
        listaDuplicati.push(persona);
      }
    }

    if (soloDipendenti && !dipendentiCessati) {
      return Promise.resolve(listaPersone);
    }

    const promises = listaPersone.map((personaz) =>
      this.getTerzoPerCompenso(personaz.codice_fiscale!, this.dataDa, this.dataA).then((data) =>
        this.processXhr(data, personaz, listaPersone),
      ),
    );
    return Promise.all(promises).then((items) => items.filter((item): item is PersonaSiper => item !== false));
  }

  private processXhr(data: ElencoSigla<TerzoPerCompenso>, personaz: PersonaSiper, listaPersons: PersonaSiper[]): PersonaSiper | false {
    if (data && data.data && data.data.elements && data.data.elements.length > 0) {
      const terzoPerCompenso = data.data.elements[0];
      // eslint-disable-next-line @typescript-eslint/prefer-for-of -- ciclo con indice
      for (let i = 0; i < listaPersons.length; i++) {
        if (listaPersons[i].codice_fiscale == terzoPerCompenso.codice_fiscale) {
          if (terzoPerCompenso.ti_dipendente_altro == 'A') {
            listaPersons[i].matricola = '';
            listaPersons[i].comune_residenza = terzoPerCompenso.ds_comune_fiscale;
            listaPersons[i].profilo = terzoPerCompenso.ds_tipo_rapporto;
          } else if (this.inServizio(personaz)) {
            return personaz;
          }
          return listaPersons[i];
        }
      }
    } else {
      if (this.inServizio(personaz)) {
        return personaz;
      }
      return false;
    }
    return false;
  }

  /** Dipendente con matricola e non cessato prima dell'inizio del periodo */
  private inServizio(personaz: PersonaSiper): boolean {
    // confronto stringa/data (la data viene convertita in testo da JavaScript)
    return personaz.matricola != null && ((personaz.data_cessazione && personaz.data_cessazione >= (this.dataDa as unknown as string)) || !personaz.data_cessazione);
  }

  buildPerson(data: PersonaSiper): UtenteLavoro {
    const userWork = { login: data.uid, userRoles: ['ROLE_USER'], struttura_appartenenza: '', isAccountLDAP: true } as UtenteLavoro;
    userWork.matricola = data.matricola;
    // valori di SIPER cosi' come arrivano (anche null)
    userWork.firstName = data.nome as string | undefined;
    userWork.lastName = data.cognome as string | undefined;
    userWork.email = data.email_comunicazioni as string | undefined;
    userWork.comune_nascita = data.comune_nascita;
    userWork.data_nascita = data.data_nascita;
    userWork.comune_residenza = data.comune_residenza;
    userWork.indirizzo_residenza = data.indirizzo_residenza;
    userWork.num_civico_residenza = data.num_civico_residenza;
    if (userWork.num_civico_residenza) {
      userWork.indirizzo_completo_residenza = data.indirizzo_residenza + ' ' + data.num_civico_residenza;
    } else {
      userWork.indirizzo_completo_residenza = data.indirizzo_residenza;
    }
    userWork.cap_residenza = data.cap_residenza;
    userWork.provincia_residenza = data.provincia_residenza;
    userWork.codice_fiscale = data.codice_fiscale;
    if (data.profilo) {
      userWork.profilo = data.profilo.trim();
    }
    let sede = '';
    if (data.struttura_appartenenza) {
      sede = data.struttura_appartenenza;
    } else if (data.sigla_sede) {
      sede = data.sigla_sede;
    }
    userWork.struttura_appartenenza = sede;
    userWork.codice_sede = data.codice_sede;
    userWork.codice_uo = data.codice_uo;
    userWork.livello = data.livello_profilo;
    userWork.allUoForUsersSpecial = data.allUoForUsersSpecial;
    userWork.uoForUsersSpecial = data.uoForUsersSpecial;
    return userWork;
  }

  /** Direttore della UO (api/rest/direttore): risposta { data }; in errore "" (prima DirettoreUoService). */
  getDirettore(uo: string): Promise<RispostaProxy<PersonaSiper | null> | ''> {
    return this.risposta(this.http.get<PersonaSiper | null>('api/rest/direttore', { params: { uo } })).then(
      (risposta): RispostaProxy<PersonaSiper | null> | '' => risposta,
      (): '' => '',
    );
  }

  getInquadramento(cdAnag: unknown): Promise<ElencoSigla<InquadramentoSigla>> {
    return this.sigla(SIGLA_REST.INQUADRAMENTO, [{ condition: 'AND', fieldName: 'cd_anag', operator: '=', fieldValue: cdAnag }]);
  }

  /**
   * Terzo per compenso di SIGLA per codice fiscale. Il periodo parte sempre dalla data calcolata
   * all'avvio (il secondo argomento non e' usato); richieste uguali condividono la stessa chiamata.
   */
  getTerzoPerCompenso(cf: string, _ser: unknown, dataA: Date | string | number): Promise<ElencoSigla<TerzoPerCompenso>> {
    const daDataFormatted = formattaData(this.dataDa, 'dd/MM/yyyy');
    const aDataFormatted = formattaData(dataA, 'dd/MM/yyyy');
    const chiaveCache = cf + '|' + daDataFormatted + '|' + aDataFormatted;
    const inCache = this.cacheTerzi[chiaveCache];
    if (inCache) {
      return inCache;
    }
    const body = {
      activePage: 0,
      maxItemsPerPage: COSTANTI.DEFAULT_VALUE_MAX_ITEM_FOR_PAGE_SIGLA_REST,
      orderBy: [{ name: 'dt_fin_validita', type: 'DESC' }],
      clauses: [
        { condition: 'AND', fieldName: 'codice_fiscale', operator: '=', fieldValue: cf },
        { condition: 'AND', fieldName: 'aData', operator: '>=', fieldValue: daDataFormatted },
        { condition: 'AND', fieldName: 'daData', operator: '<=', fieldValue: aDataFormatted },
      ],
    };
    // i parametri senza valore non si inviano
    const params: Record<string, string> = { proxyURL: SIGLA_REST.TERZO_PER_COMPENSO };
    if (cf != null) params['codice_fiscale'] = cf;
    if (daDataFormatted != null) params['dataDa'] = daDataFormatted;
    if (aDataFormatted != null) params['dataA'] = aDataFormatted;
    const promise = this.codaTerzi(() => this.risposta(this.http.post<{ elements?: TerzoPerCompenso[] } | null>('api/rest/terzoPerCompenso', body, { params })));
    this.cacheTerzi[chiaveCache] = promise;
    // in caso di errore la chiamata si ripete alla richiesta successiva
    promise.catch(() => {
      delete this.cacheTerzi[chiaveCache];
    });
    return promise;
  }

  getModalitaPagamento(cdTerzo: unknown): Promise<ElencoSigla<ModalitaPagamento>> {
    return this.sigla(SIGLA_REST.MOD_PAGAMENTO, [{ condition: 'AND', fieldName: 'cd_terzo', operator: '=', fieldValue: cdTerzo }]);
  }

  getMandatiMissioneSigla(rimborso: RiferimentiMissioneSigla): Promise<ElencoSigla<MandatoMissione>> {
    return this.sigla(SIGLA_REST.MANDATO_MISSIONE_SIGLA, [
      { condition: 'AND', fieldName: 'cd_cds_doc_amm', operator: '=', fieldValue: rimborso.cdCdsSigla },
      { condition: 'AND', fieldName: 'cd_uo_doc_amm', operator: '=', fieldValue: rimborso.cdUoSigla },
      { condition: 'AND', fieldName: 'esercizio_doc_amm', operator: '=', fieldValue: rimborso.esercizioSigla },
      { condition: 'AND', fieldName: 'ds_tipo_doc_amm', operator: '=', fieldValue: 'Missione' },
      { condition: 'AND', fieldName: 'pg_doc_amm', operator: '=', fieldValue: rimborso.pgMissioneSigla },
    ]);
  }

  getMandato(cdTerzo: unknown, annoMandato: unknown, numeroMandato: unknown): Promise<ElencoSigla<MandatoSigla>> {
    return this.sigla(SIGLA_REST.MANDATO, [
      { condition: 'AND', fieldName: 'cd_tipo_documento_cont', operator: '=', fieldValue: 'MAN' },
      { condition: 'AND', fieldName: 'soloAnticipi', operator: '=', fieldValue: 'S' },
      { condition: 'AND', fieldName: 'stato', operator: '=', fieldValue: 'P' },
      { condition: 'AND', fieldName: 'cd_terzo', operator: '=', fieldValue: cdTerzo },
      { condition: 'AND', fieldName: 'esercizio', operator: '=', fieldValue: annoMandato },
      { condition: 'AND', fieldName: 'pg_documento_cont', operator: '=', fieldValue: numeroMandato },
    ]);
  }

  getTipiSpesa(inquadramento: unknown, data: unknown, nazione: unknown, trattamento: unknown): Promise<ElencoSigla<TipoSpesa>> {
    const clauses: Clausola[] = [
      { condition: 'AND', fieldName: 'nazione', operator: '=', fieldValue: nazione },
      { condition: 'AND', fieldName: 'condizioneTipiSpesaMissione', operator: '=', fieldValue: 'S' },
      { condition: 'AND', fieldName: 'ammissibileRimborso', operator: '=', fieldValue: trattamento === 'T' },
    ];
    // la clausola dell'inquadramento solo se e' valorizzato
    if (inquadramento) {
      clauses.push({ condition: 'AND', fieldName: 'inquadramento', operator: '=', fieldValue: inquadramento });
    }
    if (data) {
      clauses.push({ condition: 'AND', fieldName: 'data', operator: '=', fieldValue: data });
    }
    return this.sigla(SIGLA_REST.TIPO_SPESA, clauses);
  }

  getTipiPasto(inquadramento: unknown, data: unknown, nazione: unknown): Promise<ElencoSigla<TipoPasto>> {
    return this.sigla(SIGLA_REST.TIPO_PASTO, [
      { condition: 'AND', fieldName: 'nazione', operator: '=', fieldValue: nazione },
      { condition: 'AND', fieldName: 'condizioneTipiPastoMissione', operator: '=', fieldValue: 'S' },
      { condition: 'AND', fieldName: 'inquadramento', operator: '=', fieldValue: inquadramento },
      { condition: 'AND', fieldName: 'data', operator: '=', fieldValue: data },
    ]);
  }

  getRimborsoKm(tipoAuto: unknown, data: unknown, nazione: unknown): Promise<ElencoSigla<RimborsoKm>> {
    return this.sigla(SIGLA_REST.RIMBORSO_KM, [
      { condition: 'AND', fieldName: 'nazione', operator: '=', fieldValue: nazione },
      { condition: 'AND', fieldName: 'condizioneRimborsoKmMissione', operator: '=', fieldValue: 'S' },
      { condition: 'AND', fieldName: 'tipoAuto', operator: '=', fieldValue: tipoAuto },
      { condition: 'AND', fieldName: 'data', operator: '=', fieldValue: data },
    ]);
  }

  getDivisa(inquadramento: unknown, data: unknown, nazione: unknown): Promise<RispostaProxy> {
    const objectContext = { context: { esercizio: 2016, cd_unita_organizzativa: '999.000', cd_cds: '999', cd_cdr: '999.000.000' } };
    const url = `${URL_REST.STANDARD}${APP_FOR_REST.SIGLA}/?proxyURL=${SIGLA_REST.DIVISA}&data=${data}&nazione=${nazione}&inquadramento=${inquadramento}`;
    return this.risposta(this.http.post<unknown>(url, objectContext));
  }

  getDatiDivisa(divisa: unknown): Promise<ElencoSigla> {
    return this.sigla(SIGLA_REST.DATI_DIVISA, [{ condition: 'AND', fieldName: 'cd_divisa', operator: '=', fieldValue: divisa }]);
  }

  validaRiga(
    inquadramento: unknown,
    data: unknown,
    nazione: unknown,
    divisa: unknown,
    cdTipoSpesa: unknown,
    cdTipoPasto: unknown,
    importoSpesa: unknown,
    km: unknown,
  ): Promise<RispostaProxy> {
    const objectPost = { data, nazione, inquadramento, importoSpesa, divisa, cdTipoSpesa, cdTipoPasto, km };
    return this.risposta(this.http.post<unknown>(`${URL_REST.STANDARD}${APP_FOR_REST.SIGLA}/?proxyURL=${SIGLA_REST.VALIDA_RIGA_RIMBORSO}`, objectPost));
  }

  getTerzoModalitaPagamento(cdTerzo: unknown, tipoPagamento: unknown): Promise<ElencoSigla<BancaTerzo>> {
    return this.sigla(SIGLA_REST.BANCA, [
      { condition: 'AND', fieldName: 'cd_terzo', operator: '=', fieldValue: cdTerzo },
      { condition: 'AND', fieldName: 'ti_pagamento', operator: '=', fieldValue: tipoPagamento },
      { condition: 'AND', fieldName: 'fl_cancellato', operator: '=', fieldValue: false },
    ]);
  }

  getTerzo(codiceFiscale: string): Promise<ElencoSigla<TerzoSigla>> {
    return this.sigla(SIGLA_REST.TERZO, [
      { condition: 'AND', fieldName: 'anagrafico.codice_fiscale', operator: '=', fieldValue: codiceFiscale },
      { condition: 'AND', fieldName: 'dt_fine_rapporto', operator: 'isnull' },
    ]);
  }
}
