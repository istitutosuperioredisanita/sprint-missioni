import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { UiService } from '../ui/ui.service';
import { ProxyService } from './proxy.service';

describe('ProxyService', () => {
  let proxy: ProxyService;
  let ctrl: HttpTestingController;
  const ui = { error: vi.fn() };
  beforeEach(() => {
    ui.error.mockReset();
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: UiService, useValue: ui }] });
    proxy = TestBed.inject(ProxyService);
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => ctrl.verify());

  /** Lascia girare le promesse in coda (le chiamate partono dentro .then). */
  const attendi = () => new Promise((r) => setTimeout(r, 0));

  it('codici UO da SIPER a SIGLA', () => {
    expect(proxy.buildUoSiglaFromUoSiper('000123')).toBe('000.123');
    expect(proxy.buildUoRichiedenteSiglaFromUoSiper({ codice_uo: '012345' })).toBe('012.345');
    expect(proxy.buildUoRichiedenteSiglaFromUoSiper({ codice_uo: null })).toBe('');
  });

  it('getUos: ricerca SIGLA via proxy con le clausole di prima', async () => {
    const esito = proxy.getUos(2026, '000', 'x');
    const req = ctrl.expectOne((r) => r.url === 'api/proxy/SIGLA/');
    expect(req.request.method).toBe('POST');
    expect(req.request.params.get('proxyURL')).toBe('ConsUnitaOrganizzativaAction.json');
    expect(req.request.body).toEqual({
      activePage: 0,
      maxItemsPerPage: 4999,
      orderBy: [{ name: 'cd_unita_organizzativa', type: 'ASC' }],
      clauses: [
        { condition: 'AND', fieldName: 'cd_unita_padre', operator: '=', fieldValue: '000' },
        { condition: 'AND', fieldName: 'esercizio_fine', operator: '>=', fieldValue: 2026 },
      ],
    });
    req.flush({ elements: [{ cd_unita_organizzativa: '000.123' }] });
    expect(await esito).toEqual({ data: { elements: [{ cd_unita_organizzativa: '000.123' }] } });
  });

  it('getTipiSpesa: inquadramento e data solo se valorizzati', () => {
    proxy.getTipiSpesa(null, undefined, 'ITALIA', 'T');
    const req = ctrl.expectOne((r) => r.url === 'api/proxy/SIGLA/');
    expect(req.request.body.clauses).toEqual([
      { condition: 'AND', fieldName: 'nazione', operator: '=', fieldValue: 'ITALIA' },
      { condition: 'AND', fieldName: 'condizioneTipiSpesaMissione', operator: '=', fieldValue: 'S' },
      { condition: 'AND', fieldName: 'ammissibileRimborso', operator: '=', fieldValue: true },
    ]);
    req.flush(null);
  });

  it('getDirettore: in errore restituisce "" invece di fallire', async () => {
    const esito = proxy.getDirettore('000.123');
    ctrl.expectOne((r) => r.url === 'api/rest/direttore').flush(null, { status: 500, statusText: 'x' });
    expect(await esito).toBe('');
  });

  it('dipendenti di un CdS: direttore aggiunto, duplicati per codice fiscale tolti, cache con copie', async () => {
    const prima = proxy.getPersonsForCds('000', '000.123', true, false);
    ctrl.expectOne((r) => r.url === 'api/rest/personForCds' && r.params.get('cds') === '000123').flush([
      { uid: 'a', codice_fiscale: 'AAA' },
      { uid: 'b', codice_fiscale: 'BBB' },
      { uid: 'b2', codice_fiscale: 'BBB' },
    ]);
    ctrl.expectOne((r) => r.url === 'api/rest/direttore' && r.params.get('uo') === '000.123').flush({ uid: 'd', codice_fiscale: 'DDD' });
    const lista = await prima;
    expect(lista.map((p: { uid: string }) => p.uid)).toEqual(['a', 'b', 'd']);
    // seconda richiesta uguale: dalla cache, senza chiamate, e con oggetti nuovi
    lista[0].uid = 'modificato';
    const seconda = await proxy.getPersonsForCds('000', '000.123', true, false);
    expect(seconda.map((p: { uid: string }) => p.uid)).toEqual(['a', 'b', 'd']);
  });

  it('UO senza persone: elenco vuoto (tenuto in cache); in errore la cache si svuota', async () => {
    const esito = proxy.getPersonsForCds(null, '000.999', true, false);
    ctrl.expectOne((r) => r.url === 'api/rest/personForUo').flush([]);
    ctrl.expectOne((r) => r.url === 'api/rest/direttore').flush('');
    expect(await esito).toEqual([]);
    expect(await proxy.getPersonsForCds(null, '000.999', true, false)).toEqual([]);

    const fallita = proxy.getPersonsForCds(null, '000.888', true, false);
    ctrl.expectOne((r) => r.url === 'api/rest/personForUo').flush(null, { status: 500, statusText: 'x' });
    ctrl.expectOne((r) => r.url === 'api/rest/direttore').flush('');
    await expect(fallita).rejects.toBeTruthy();
    await attendi();
    proxy.getPersonsForCds(null, '000.888', true, false);
    ctrl.expectOne((r) => r.url === 'api/rest/personForUo').flush([]);
    ctrl.expectOne((r) => r.url === 'api/rest/direttore').flush('');
  });

  it('getPerson: dati del dipendente completati dal terzo per compenso (non dipendente)', async () => {
    const esito = proxy.getPerson('mario.rossi');
    ctrl.expectOne('api/account-info?username=mario.rossi').flush({
      uid: 'mario.rossi', nome: 'Mario', cognome: 'Rossi', codice_fiscale: 'RSS', matricola: '123',
      indirizzo_residenza: 'Via Roma', num_civico_residenza: '1', profilo: ' Ricercatore ', sigla_sede: 'ISS', livello_profilo: 'III',
    });
    await attendi();
    const terzo = ctrl.expectOne((r) => r.url === 'api/rest/terzoPerCompenso');
    expect(terzo.request.params.get('codice_fiscale')).toBe('RSS');
    terzo.flush({ elements: [{ ti_dipendente_altro: 'A', ds_tipo_rapporto: 'Assegnista', ds_comune_fiscale: 'MILANO' }] });
    const p = await esito;
    expect(p).toMatchObject({
      login: 'mario.rossi', firstName: 'Mario', lastName: 'Rossi', matricola: '', profilo: 'Assegnista',
      comune_residenza: 'MILANO', indirizzo_completo_residenza: 'Via Roma 1', struttura_appartenenza: 'ISS', livello: 'III',
      userRoles: ['ROLE_USER'], isAccountLDAP: true,
    });
  });

  it('getPerson: senza terzo per compenso mostra l\'errore', async () => {
    const esito = proxy.getPerson('x');
    ctrl.expectOne('api/account-info?username=x').flush({ uid: 'x', codice_fiscale: 'CF1', profilo: 'Tecnico' });
    await attendi();
    ctrl.expectOne((r) => r.url === 'api/rest/terzoPerCompenso').flush({ elements: [] });
    const p = await esito;
    expect(ui.error).toHaveBeenCalledWith('Errore recupero dati per il codice fiscale CF1');
    expect(p?.profilo).toBe('Tecnico');
  });
  it('elenco dei dipendenti salvato anche nella sessione del browser: dopo un F5 nessuna chiamata', async () => {
    const prima = proxy.getPersonsForCds(null, '000.321', true, false);
    ctrl.expectOne((r) => r.url === 'api/rest/personForUo').flush([{ uid: 'a', codice_fiscale: 'AAA' }]);
    ctrl.expectOne((r) => r.url === 'api/rest/direttore').flush('');
    await prima;
    expect(Object.keys(sessionStorage).some((k) => k.startsWith('missioni-cache-persone|'))).toBe(true);
    // un nuovo servizio (come dopo il ricaricamento della pagina) legge la sessione del browser
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: UiService, useValue: ui }] });
    const dopoF5 = TestBed.inject(ProxyService);
    ctrl = TestBed.inject(HttpTestingController);
    expect((await dopoF5.getPersonsForCds(null, '000.321', true, false)).map((p: { uid: string }) => p.uid)).toEqual(['a']);
    ctrl.expectNone((r) => r.url === 'api/rest/personForUo');
  });

  it('elenco scaduto nella sessione del browser: si ricarica', async () => {
    sessionStorage.setItem('missioni-cache-persone|uo|000.555|true|false', JSON.stringify({ scadenza: Date.now() - 1, lista: [{ uid: 'vecchio' }] }));
    const esito = proxy.getPersonsForCds(null, '000.555', true, false);
    ctrl.expectOne((r) => r.url === 'api/rest/personForUo').flush([{ uid: 'nuovo', codice_fiscale: 'N' }]);
    ctrl.expectOne((r) => r.url === 'api/rest/direttore').flush('');
    expect((await esito).map((p: { uid: string }) => p.uid)).toEqual(['nuovo']);
  });

  it('terzo per compenso: al massimo 4 chiamate in volo, le altre partono quando si liberano', async () => {
    const esiti = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6'].map((cf) => proxy.getTerzoPerCompenso(cf, null, new Date()));
    await attendi();
    let inVolo = ctrl.match((r) => r.url === 'api/rest/terzoPerCompenso');
    expect(inVolo.map((r) => r.request.params.get('codice_fiscale'))).toEqual(['C1', 'C2', 'C3', 'C4']);
    inVolo[0].flush({ elements: [] });
    inVolo[1].flush(null, { status: 500, statusText: 'x' });
    await attendi();
    const altre = ctrl.match((r) => r.url === 'api/rest/terzoPerCompenso');
    expect(altre.map((r) => r.request.params.get('codice_fiscale'))).toEqual(['C5', 'C6']);
    inVolo = [...inVolo.slice(2), ...altre];
    inVolo.forEach((r) => r.flush({ elements: [] }));
    const risultati = await Promise.allSettled(esiti);
    expect(risultati.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'fulfilled', 'fulfilled', 'fulfilled', 'fulfilled']);
  });
});
