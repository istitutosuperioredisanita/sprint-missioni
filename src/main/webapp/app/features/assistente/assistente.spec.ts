import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';

import { StatoAppService } from '../../core/sessione/stato-app.service';
import { campiProposta } from '../ordine-missione/pagina/ordine-missione.component';
import { markdownAssistente } from './assistente.component';
import { AssistenteService, percorsoAzione } from './assistente.service';
import { cercaFaq, propostaDaTesto, rispondiLocale } from './assistente-locale';

describe('AssistenteService', () => {
  let http: HttpTestingController;
  let servizio: AssistenteService;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideTranslateService()] });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(StatoAppService).set('account', { login: 'mario.rossi' });
    servizio = TestBed.inject(AssistenteService);
  });
  afterEach(() => http.verify());

  it('risponde nel browser: FAQ lette una volta, conversazione salvata per utente, nessuna chiamata a servizi AI', async () => {
    servizio.verifica();
    expect(servizio.pronto()).toBe(true);
    const prima = servizio.invia('spese taxi');
    expect(servizio.inAttesa()).toBe(true);
    http.expectOne('api/rest/config/faq').flush([{ tipo: 'Spese', anomalia: 'Taxi', risposta: 'Il taxi si rimborsa se autorizzato.' }]);
    await prima;
    expect(servizio.inAttesa()).toBe(false);
    expect(servizio.messaggi().at(-1)?.testo).toContain('Il taxi si rimborsa');
    await servizio.invia('taxi autorizzato');
    http.expectNone('api/rest/config/faq');
    http.expectNone((r) => r.url.includes('assistente'));
    expect(JSON.parse(sessionStorage.getItem('missioni-assistente')!).login).toBe('mario.rossi');

    servizio.nuovaConversazione();
    expect(servizio.messaggi()).toEqual([]);
  });

  it('domande di al massimo 1000 caratteri; nel browser restano gli ultimi 30 messaggi', async () => {
    servizio.messaggi.set(Array.from({ length: 40 }, (_, i) => ({ ruolo: 'utente', testo: `m${i}` }) as const));
    const invio = servizio.invia('x'.repeat(1500));
    http.expectOne('api/rest/config/faq').flush([]);
    await invio;
    expect(servizio.messaggi()).toHaveLength(30);
    expect(servizio.messaggi().at(-2)!.testo).toHaveLength(1000);
  });

  it('nuovo ordine guidato: il contesto passa da una domanda all\'altra e resta dopo F5, "Nuova conversazione" lo toglie', async () => {
    servizio.verifica();
    await servizio.invia('Prepara un nuovo ordine di missione');
    expect(servizio.messaggi().at(-1)!.testo).toBe('assistente.locale.ordine.destinazione');
    expect(JSON.parse(sessionStorage.getItem('missioni-assistente')!).contesto).toEqual({ tipo: 'ordine', proposta: {} });
    // un nuovo servizio (F5) riprende conversazione e contesto
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideTranslateService()] });
    TestBed.inject(StatoAppService).set('account', { login: 'mario.rossi' });
    const dopo = TestBed.inject(AssistenteService);
    http = TestBed.inject(HttpTestingController);
    dopo.verifica();
    await dopo.invia('Napoli');
    expect(dopo.messaggi().at(-1)!.testo).toBe('assistente.locale.ordine.date');
    expect(JSON.parse(sessionStorage.getItem('missioni-assistente')!).contesto.proposta).toEqual({ destinazione: 'Napoli', tipoMissione: 'I' });
    dopo.nuovaConversazione();
    expect(JSON.parse(sessionStorage.getItem('missioni-assistente')!).contesto).toBeNull();
  });

  it('la proposta di ordine si prende una volta sola e solo dallo stesso utente', () => {
    servizio.proponiOrdine({ destinazione: 'Milano' });
    expect(servizio.prendiProposta('altro.utente')).toBeNull();
    expect(servizio.prendiProposta('mario.rossi')).toEqual({ destinazione: 'Milano' });
    expect(servizio.prendiProposta('mario.rossi')).toBeNull();
  });
});

describe('assistente: pagine, proposta e markdown', () => {
  it('percorsoAzione: pagine note, documento solo con id', () => {
    expect(percorsoAzione({ tipo: 'pagina', pagina: 'elenco-rimborsi' })).toBe('/elenco-rimborsi-missione');
    expect(percorsoAzione({ tipo: 'pagina', pagina: 'rimborso', id: 7 })).toBe('/rimborso-missione/7');
    expect(percorsoAzione({ tipo: 'pagina', pagina: 'ordine' })).toBeNull();
    expect(percorsoAzione({ tipo: 'pagina', pagina: 'javascript:alert(1)' })).toBeNull();
  });

  it('campiProposta: date locali, trattamento per l\'estero, campi sconosciuti ignorati', () => {
    expect(
      campiProposta({
        tipoMissione: 'E',
        destinazione: 'Parigi',
        oggetto: 'Convegno',
        dataInizioMissione: '2027-01-10T08:30',
        dataFineMissione: 'non valida',
        uid: 'altro',
      }),
    ).toEqual({
      tipoMissione: 'E',
      trattamento: 'R',
      destinazione: 'Parigi',
      oggetto: 'Convegno',
      dataInizioMissione: new Date(2027, 0, 10, 8, 30),
    });
    expect(campiProposta({ tipoMissione: 'X' })).toEqual({});
  });

  it('markdownAssistente: grassetto, elenchi e a capo', () => {
    expect(markdownAssistente('**Ordine 2026/1**\n- uno\n- due')).toContain('<strong>Ordine 2026/1</strong>');
    expect(markdownAssistente('**Ordine 2026/1**\n- uno\n- due')).toContain('<li>uno</li>');
    expect(markdownAssistente('')).toBe('');
  });
});

describe('assistente locale (senza AI)', () => {
  const t = (k: string, p?: Record<string, unknown>) => (p ? `${k} ${JSON.stringify(p)}` : k);
  const oggi = new Date(2026, 11, 21);
  const faq = [
    { tipo: '3. Autorizzazioni aggiuntive', anomalia: 'Come richiedo l\'uso del taxi?', risposta: 'Nella sezione Taxi dell\'ordine. Linee guida § 3.4' },
    { tipo: '5. Rimborso della missione', anomalia: 'Posso indicare il taxi nel rimborso se non l\'avevo richiesto nell\'ordine?', risposta: 'No, serve l\'autorizzazione nell\'ordine.' },
    { tipo: '3. Autorizzazioni aggiuntive', anomalia: 'Come richiedo un anticipo?', risposta: 'Con la richiesta di anticipo dell\'ordine.' },
    { tipo: '5. Rimborso della missione', anomalia: 'Come inserisco i giustificativi di spesa?', risposta: 'Allega le ricevute a ogni dettaglio di spesa.' },
    { tipo: '5. Rimborso della missione', anomalia: 'Quando posso inserire il rimborso della missione?', risposta: 'Dopo la fine della missione, con l\'ordine approvato.' },
    { tipo: '7. Annullamento', anomalia: 'Come annullo un ordine di missione approvato?', risposta: 'Dalla pagina degli annullamenti.' },
  ];
  const ordini = [
    { id: 1, anno: 2026, numero: 3, destinazione: 'Roma', dataInizioMissione: '2026-03-12T08:00', decodeStatoFlusso: 'In firma' },
    { id: 2, anno: 2026, numero: 5, destinazione: 'Bologna', decodeStato: 'Definitivo' },
  ];
  const fonte = {
    faq: async () => faq,
    ordini: async (anno: number) => (anno === 2026 ? ordini : []),
    rimborsi: async () => [],
  };
  const chiedi = (d: string, contesto: Parameters<typeof rispondiLocale>[4] = null) => rispondiLocale(d, fonte, t, oggi, contesto);

  it('documenti, pagine e aiuto; se manca un dato chiede quale invece di indovinare', async () => {
    const o = await chiedi('A che punto sono i miei ordini?');
    expect(o.testo).toContain('"totale":2');
    expect(o.testo.indexOf('2026/5')).toBeLessThan(o.testo.indexOf('2026/3'));
    expect(o.testo).toContain('*In firma*');
    expect(o.azioni.map((a) => `${a.pagina}${a.id ?? ''} ${a.numero ?? ''}`.trim())).toEqual(['elenco-ordini', 'ordine2 2026/5', 'ordine1 2026/3']);
    // anche con errori di battitura e sinonimi
    expect((await chiedi('stato delle mie missoni')).azioni[0].pagina).toBe('elenco-ordini');
    expect((await chiedi('i miei rimborzi')).testo).toBe('assistente.locale.nessun-rimborsi');

    expect((await chiedi('voglio annullare un ordine')).azioni[0].pagina).toBe('annullamento-ordine');
    expect((await chiedi('nuovo rimborso')).azioni[0].pagina).toBe('nuovo-rimborso');
    expect((await chiedi('Dati della patente')).azioni[0].pagina).toBe('dati-patente');
    expect((await chiedi('Dove inserisco la patente?')).azioni[0].pagina).toBe('dati-patente');
    const aiuto = await chiedi('Ciao');
    expect(aiuto.testo).toBe('assistente.locale.aiuto');
    expect(aiuto.suggerimenti).toContain('assistente.esempi.nuovo-ordine');

    // richieste a meta': si chiede di scegliere
    const annulla = await chiedi('voglio annullare');
    expect(annulla.testo).toBe('assistente.locale.scegli.annullamento');
    expect(annulla.suggerimenti).toEqual(['assistente.locale.scelte.annulla-ordine', 'assistente.locale.scelte.annulla-rimborso']);
    expect((await chiedi('i miei documenti')).suggerimenti).toEqual(['assistente.esempi.stato-ordini', 'assistente.esempi.stato-rimborsi']);
    const rimborso = await chiedi('rimborso');
    expect(rimborso.testo).toContain('assistente.locale.scegli.argomento');
    expect(rimborso.suggerimenti).toHaveLength(3);
  });

  it('FAQ: risponde solo se sicuro, se piu\' domande vanno bene chiede quale, se non capisce propone gli argomenti', async () => {
    const anticipo = await chiedi('come si chiede un anticpo?');
    expect(anticipo.testo).toContain('**Come richiedo un anticipo?**');
    expect(anticipo.testo).toContain('assistente.locale.faq-trovata');

    const giustificativi = await chiedi('dove metto gli scontrini');
    expect(giustificativi.testo).toContain('**Come inserisco i giustificativi di spesa?**');
    expect(giustificativi.testo).toContain('Allega le ricevute');

    // la domanda esatta di un pulsante: quella FAQ, senza dubbi
    const esatta = await chiedi('Come richiedo l\'uso del taxi?');
    expect(esatta.testo).toContain('Nella sezione Taxi');
    expect(esatta.testo).not.toContain('Linee guida');

    // "taxi" da solo: due FAQ possibili, si chiede quale
    const taxi = await chiedi('taxi');
    expect(taxi.testo).toBe('assistente.locale.faq-scegli');
    expect(taxi.suggerimenti).toEqual(expect.arrayContaining(['Come richiedo l\'uso del taxi?', 'Posso indicare il taxi nel rimborso se non l\'avevo richiesto nell\'ordine?']));

    // niente di pertinente: nessuna risposta a caso
    const bici = await chiedi('parcheggio della bicicletta');
    expect(bici.testo).toBe('assistente.locale.non-capito');
    expect(bici.suggerimenti!.length).toBeGreaterThan(5);

    // un argomento: le sue domande frequenti
    const argomento = await chiedi('Domande frequenti: rimborso');
    expect(argomento.suggerimenti).toEqual(['Posso indicare il taxi nel rimborso se non l\'avevo richiesto nell\'ordine?',
      'Come inserisco i giustificativi di spesa?', 'Quando posso inserire il rimborso della missione?']);
    expect(cercaFaq('come posso', faq, t)).toBeNull();
  });

  it('nuovo ordine guidato: chiede destinazione, date, mese e Italia o estero, poi propone l\'ordine', async () => {
    const inizio = await chiedi('Prepara un nuovo ordine di missione');
    expect(inizio.testo).toBe('assistente.locale.ordine.destinazione');
    const date = await chiedi('castel gandolfo', inizio.contesto);
    expect(date.testo).toContain('assistente.locale.ordine.date');
    expect(date.contesto!.proposta).toEqual({ destinazione: 'Castel Gandolfo' });
    // "dal 10 al 12" senza mese: si chiede quale, con i due mesi possibili
    const mese = await chiedi('dal 10 al 12', date.contesto);
    expect(mese.testo).toContain('assistente.locale.ordine.mese');
    expect(mese.suggerimenti).toEqual([
      'assistente.locale.ordine.date-scelta {"inizio":"10/01/2027","fine":"12/01/2027"}',
      'assistente.locale.ordine.date-scelta {"inizio":"10/02/2027","fine":"12/02/2027"}',
    ]);
    const tipo = await chiedi('Dal 10/01/2027 al 12/01/2027', mese.contesto);
    expect(tipo.testo).toContain('assistente.locale.ordine.tipo');
    const pronto = await chiedi('Missione in Italia', tipo.contesto);
    expect(pronto.azioni[0]).toEqual({ tipo: 'proposta-ordine', pagina: 'nuovo-ordine', dati: {
      destinazione: 'Castel Gandolfo', dataInizioMissione: '2027-01-10T08:00', dataFineMissione: '2027-01-12T19:00', tipoMissione: 'I' } });
    // una correzione dopo la proposta
    const corretta = await chiedi('destinazione Torino', pronto.contesto);
    expect(corretta.azioni[0].dati).toMatchObject({ destinazione: 'Torino', dataInizioMissione: '2027-01-10T08:00' });
    // date passate o invertite: si richiedono
    expect((await chiedi('dal 10/12/2026 al 12/12/2026', date.contesto)).testo).toContain('assistente.locale.ordine.date-passate');
    expect((await chiedi('dal 12/03/2027 al 10/03/2027', date.contesto)).testo).toContain('assistente.locale.ordine.date-invertite');
    // una domanda sulle regole durante la preparazione non cambia l'ordine; "lascia stare" lo chiude
    expect((await chiedi('Come richiedo un anticipo?', date.contesto)).testo).toContain('**Come richiedo un anticipo?**');
    expect((await chiedi('lascia stare', date.contesto)).contesto).toBeNull();

    // tutto in una frase
    const subito = await chiedi('Prepara un ordine per una missione a Parigi dal 30 marzo al 2 aprile 2027 per il convegno di epidemiologia, estero');
    expect(subito.azioni[0].dati).toEqual({ destinazione: 'Parigi', tipoMissione: 'E', dataInizioMissione: '2027-03-30T08:00',
      dataFineMissione: '2027-04-02T19:00', oggetto: 'convegno di epidemiologia' });
  });

  it('documenti con filtri e seguiti: stato, destinazione, anno, numero, ultimo; "apri il secondo", "e i rimborsi?"', async () => {
    const conStati = [
      { id: 1, anno: 2026, numero: 3, destinazione: 'Roma', stato: 'DEF', statoFlusso: 'APP', decodeStatoFlusso: 'Approvato' },
      { id: 2, anno: 2026, numero: 5, destinazione: 'Bologna', stato: 'CON', statoFlusso: 'INV', decodeStatoFlusso: 'In firma' },
      { id: 4, anno: 2026, numero: 8, destinazione: 'Milano', stato: 'INS', decodeStato: 'Inserito' },
      { id: 9, anno: 2025, numero: 40, destinazione: 'Parigi', stato: 'DEF', decodeStato: 'Definitivo' },
    ];
    const f = { ...fonte, ordini: async (anno: number) => conStati.filter((o) => o.anno === anno) };
    const q = (d: string, ctx: Parameters<typeof rispondiLocale>[4] = null) => rispondiLocale(d, f, t, oggi, ctx);
    const numeri = (r: Awaited<ReturnType<typeof q>>) => r.azioni.filter((a) => a.pagina === 'ordine').map((a) => a.numero);

    expect(numeri(await q('i miei ordini in firma'))).toEqual(['2026/5']);
    expect(numeri(await q('ordini per Parigi'))).toEqual(['2025/40']);
    expect((await q('quanti ordini ho fatto nel 2025?')).testo).toContain('"totale":1,"anno":2025');
    expect(numeri(await q('il mio ultimo ordine'))).toEqual(['2026/8']);
    const preciso = await q('ordine 2026/5');
    expect(preciso.testo).toContain('*In firma*');
    expect(numeri(preciso)).toEqual(['2026/5']);
    expect((await q('ordini respinti')).testo).toContain('assistente.locale.nessun-filtro');

    const elenco = await q('i miei ordini');
    expect(numeri(await q('apri il secondo', elenco.contesto))).toEqual(['2026/5']);
    expect((await q('e i rimborsi?', elenco.contesto)).testo).toBe('assistente.locale.nessun-rimborsi');
    expect(numeri(await q('solo quelli in firma', elenco.contesto))).toEqual(['2026/5']);
    // non sono richieste sui documenti
    expect((await q('annullare rimborso approvato')).azioni[0].pagina).toBe('annullamento-rimborso');
    expect((await q('grazie', elenco.contesto)).testo).toBe('assistente.locale.prego');
  });

  it('seguiti sulle FAQ: "il primo" sceglie, "e per l\'anticipo?" riprende la domanda, "no, non e\' questa" propone le altre', async () => {
    const taxi = await chiedi('taxi');
    expect((await chiedi('il primo', taxi.contesto)).testo).toContain('**Come richiedo l\'uso del taxi?**');
    const domanda = await chiedi('come richiedo il taxi?');
    expect(domanda.testo).toContain('**Come richiedo l\'uso del taxi?**');
    expect((await chiedi('e per l\'anticipo?', domanda.contesto)).testo).toContain('**Come richiedo un anticipo?**');
    const altre = await chiedi('no, non è questa', domanda.contesto);
    expect(altre.testo).toBe('assistente.locale.forse');
    expect(altre.suggerimenti).toContain('Posso indicare il taxi nel rimborso se non l\'avevo richiesto nell\'ordine?');
  });

  it('nuovo ordine: Italia o estero dalla citta\', giorni della settimana, durata e orari', async () => {
    expect((await chiedi('devo andare a Bruxelles da lunedì a mercoledì')).azioni[0].dati).toEqual({
      destinazione: 'Bruxelles', tipoMissione: 'E', dataInizioMissione: '2026-12-28T08:00', dataFineMissione: '2026-12-30T19:00' });
    expect((await chiedi('missione a Torino il 10 marzo per 3 giorni dalle 9 alle 18')).azioni[0].dati).toEqual({
      destinazione: 'Torino', tipoMissione: 'I', dataInizioMissione: '2027-03-10T09:00', dataFineMissione: '2027-03-12T18:00' });
    // non e' una destinazione: "a inviare"
    expect(propostaDaTesto('ordine da inviare a firmare', oggi)).toBeNull();
  });

  it('propostaDaTesto: destinazione anche in minuscolo, date con anno futuro se manca', () => {
    expect(propostaDaTesto('Prepara un ordine per Milano dal 10/03 al 12/03', oggi)).toEqual({
      destinazione: 'Milano', tipoMissione: 'I', dataInizioMissione: '2027-03-10T08:00', dataFineMissione: '2027-03-12T19:00',
    });
    expect(propostaDaTesto('ordine per una missione a reggio emilia dal 10 al 12 del prossimo mese', oggi)).toMatchObject({
      destinazione: 'Reggio Emilia', dataInizioMissione: '2027-01-10T08:00', dataFineMissione: '2027-01-12T19:00',
    });
    expect(propostaDaTesto('missione a Napoli domani', oggi)).toMatchObject({ dataInizioMissione: '2026-12-22T08:00', dataFineMissione: '2026-12-22T19:00' });
    expect(propostaDaTesto('crea un nuovo ordine', oggi)).toBeNull();
  });
});
