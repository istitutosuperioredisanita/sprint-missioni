import { expect, Page, test } from '@playwright/test';

import { chiudiNotifica, loginAndOpen, scegli, suggerimenti } from './mock-backend';
import { ACCOUNT, backendOrdine, json, ORDINE_INS } from './ordine-mock';

/** Pagina dell'ordine di missione (app-ordine-missione). */

function collectErrors(page: Page) {
  const errors: string[] = [];
  const ignored = [/apps\.cnr\.it/, /Failed to load resource/];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !ignored.some((re) => re.test(msg.text()))) errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

const modal = (page: Page) => page.locator('cdk-dialog-container').last();

async function confermaModale(page: Page, testo: RegExp | string) {
  await expect(modal(page)).toContainText(testo);
  await modal(page).getByRole('button', { name: 'Conferma' }).click();
}

async function chiudiModale(page: Page, testo: RegExp | string) {
  await expect(modal(page)).toContainText(testo);
  await modal(page).getByTestId('chiudi-messaggio').click();
  await expect(page.locator('cdk-dialog-container')).toHaveCount(0);
}

const hash = (page: Page) => page.evaluate(() => location.hash);
test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

test('nuovo ordine: dati del richiedente, ricerche SIGLA a cascata, CUP della GAE e salvataggio in bozza', async ({ page }) => {
  const errors = collectErrors(page);
  const { ctx } = await backendOrdine(page, null);
  await loginAndOpen(page, '/ordine-missione');

  const pagina = page.getByTestId('ordine-missione');
  await expect(pagina.locator('app-info-account')).toContainText('Rossi Mario');
  // CdS del richiedente (prime 3 cifre della UO), UO unica, CdR unico, GAE unica: tutto impostato a cascata
  await expect(page.getByTestId('cds-spesa')).toHaveValue('000 Sede centrale');
  await expect(page.getByTestId('uo-spesa')).toHaveValue('000.123 Reparto epidemiologia');
  await expect(page.getByTestId('cdr-spesa')).toHaveValue('000.123.000 CdR epidemiologia');
  await expect(page.getByTestId('gae')).toHaveValue('GAE01 Ricerca corrente');
  // la GAE ha un solo CUP: impostato e non modificabile
  await expect(page.getByTestId('cup')).toHaveValue('CUP-UNICO');
  await expect(page.getByTestId('cup')).toBeDisabled();
  // clausole della ricerca
  const gae = ctx.sigla.find((s) => s.proxyURL === 'ConsGAEAction.json')!.body;
  expect(gae.clauses.map((c: any) => c.fieldName)).toEqual(['esercizio', 'cd_centro_responsabilita', 'ti_gestione', 'cd_centro_responsabilita']);
  expect(ctx.sigla.find((s) => s.proxyURL === 'ConsCapitoloAction.json')!.body.clauses.at(-1)).toEqual({
    condition: 'AND', fieldName: 'fl_missioni_presidenza', operator: '=', fieldValue: false,
  });

  // missione estera: trattamento "Rimborso Documentato" e nazione
  await scegli(page.getByTestId('tipo-missione'), 'Estera');
  await expect(page.getByTestId('trattamento')).toContainText('Rimborso Documentato');
  await page.getByTestId('nazione').click();
  await page.getByTestId('nazione').fill('bel');
  await suggerimenti(page).filter({ hasText: 'Belgio' }).click();
  await page.getByTestId('destinazione').fill('Bruxelles');
  await page.getByTestId('oggetto').fill('Riunione progetto europeo');

  // date su giorni diversi: compare "obbligo di rientro"
  await expect(page.getByTestId('obbligo-rientro')).toHaveCount(0);
  await page.getByTestId('data-inizio').fill('2026-12-10');
  await page.getByTestId('data-inizio').blur();
  await page.getByTestId('ora-inizio').fill('08:30');
  await page.getByTestId('ora-inizio').blur();
  await page.getByTestId('data-fine').fill('2026-12-12');
  await page.getByTestId('data-fine').blur();
  await expect(page.getByTestId('ora-fine')).toHaveValue('00:00');
  await page.getByTestId('ora-fine').fill('18:15');
  await page.getByTestId('ora-fine').blur();
  await expect(page.getByTestId('obbligo-rientro')).toBeVisible();
  // la fine non puo' precedere l'inizio
  await page.getByTestId('data-inizio').fill('2026-12-20');
  await page.getByTestId('data-inizio').blur();
  await expect(page.getByTestId('data-inizio')).toHaveValue('2026-12-10');

  // campi obbligatori ancora vuoti: niente chiamata al server, riepilogo degli errori con il focus e campi segnati
  await page.getByTestId('salva').click();
  const riepilogo = page.getByTestId('riepilogo-errori');
  await expect(riepilogo).toBeFocused();
  await expect(riepilogo).toContainText('Prima di salvare correggi questi 3 campi');
  await expect(riepilogo.getByRole('button')).toHaveText([
    'Partenza Da: campo obbligatorio',
    'Obbligo di Rientro Giornaliero: campo obbligatorio',
    'Importo Presunto €: campo obbligatorio',
  ]);
  expect(ctx.ordini.filter((o) => o.method === 'POST')).toEqual([]);
  await expect(page.getByTestId('importo-presunto')).toHaveAttribute('aria-invalid', 'true');
  // il link del riepilogo porta sul campo; i campi sistemati spariscono dal riepilogo
  await riepilogo.getByRole('button', { name: /Importo Presunto/ }).click();
  await expect(page.getByTestId('importo-presunto')).toBeFocused();
  await page.getByTestId('importo-presunto').fill('250');
  await expect(riepilogo.getByRole('button')).toHaveText([
    'Partenza Da: campo obbligatorio',
    'Obbligo di Rientro Giornaliero: campo obbligatorio',
  ]);
  await scegli(page.getByTestId('partenza'), 'Sede di Lavoro');
  await scegli(page.getByTestId('obbligo-rientro'), 'Sì');
  await expect(riepilogo).toHaveCount(0);
  await expect(page.getByTestId('importo-presunto')).not.toHaveAttribute('aria-invalid', 'true');

  const vociPrima = await page.evaluate(() => history.length);
  await page.getByTestId('salva').click();
  await chiudiNotifica(page, 'Ordine Missione salvata in bozza con successo');
  await expect.poll(() => hash(page)).toBe('#/ordine-missione/44');
  // il nuovo indirizzo sostituisce quello della pagina vuota: "Chiudi" torna alla schermata prima di "Nuovo ordine"
  expect(await page.evaluate(() => history.length)).toBe(vociPrima);

  const post = ctx.ordini.find((o) => o.method === 'POST')!.body;
  expect(post).toMatchObject({
    uid: 'mario.rossi', nominativo: 'Rossi Mario', tipoMissione: 'E', trattamento: 'R', nazione: 1, priorita: '1', destinazione: 'Bruxelles',
    cdsSpesa: '000', uoSpesa: '000.123', cdrSpesa: '000.123.000', gae: 'GAE01', cup: 'CUP-UNICO', uoRich: '000.123', cdsRich: '000', anno: new Date().getFullYear(),
    importoPresunto: 250, obbligoRientro: 'S', partenzaDa: 'S',
  });
  // data di inserimento come DateUtils.convertLocalDateToServer
  expect(post.dataInserimento).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
  // testi mai compilati: arrivano al server come non compilati (null), non come stringa vuota
  expect(post).toMatchObject({ note: null, partenzaDaAltro: null, noteSegreteria: null });
  expect(new Date(post.dataInizioMissione)).toEqual(new Date(2026, 11, 10, 8, 30));
  expect(new Date(post.dataFineMissione)).toEqual(new Date(2026, 11, 12, 18, 15));
  expect(errors).toEqual([]);
});


test('ordine in bozza: dati caricati, impegno, cronologia, mezzi, modifica e invio alla firma', async ({ page }) => {
  const errors = collectErrors(page);
  const { ctx } = await backendOrdine(page, ORDINE_INS);
  await loginAndOpen(page, '/ordine-missione/2');

  await expect(page.getByTestId('stato-ordine')).toContainText('2026/7');
  await expect(page.getByTestId('stato-ordine')).toContainText('15/10/2026');
  await expect(page.getByTestId('destinazione')).toHaveValue('Milano');
  await expect(page.getByTestId('priorita')).toContainText('Importante');
  await expect(page.getByTestId('voce')).toHaveValue('13.010 Missioni');
  await expect(page.getByTestId('data-inizio')).toHaveValue('2026-11-20');
  await expect(page.getByTestId('ora-fine')).toHaveValue('19:00');
  // stesso giorno: nessun obbligo di rientro
  await expect(page.getByTestId('obbligo-rientro')).toHaveCount(0);
  await expect(page.getByTestId('totale-dettagli')).toContainText('123,40');
  // il dipendente non si sceglie su un ordine esistente
  await expect(page.locator('app-utente-lavoro')).toHaveCount(0);

  // impegno: finestra con disponibilita' e stato
  await page.getByTestId('info-impegno').click();
  await expect(page.getByTestId('finestra-impegno')).toContainText('Impegno missioni');
  await expect(page.getByTestId('finestra-impegno')).toContainText('800,5');
  await expect(page.getByTestId('finestra-impegno')).toContainText('definitivo');
  await page.getByRole('button', { name: 'Chiudi' }).last().click();

  // cronologia vuota
  await page.getByTestId('cronologia').click();
  await expect(page.getByTestId('finestra-cronologia')).toBeVisible();
  await page.keyboard.press('Escape');

  // taxi richiesto: auto propria e noleggio non selezionabili
  await expect(page.getByTestId('taxi')).toBeEnabled();
  await expect(page.getByTestId('auto-propria')).toBeDisabled();
  await expect(page.getByTestId('auto-noleggio')).toBeDisabled();

  // un obbligatorio svuotato a mano blocca il salvataggio: riepilogo e messaggio sotto il campo
  await page.getByTestId('oggetto').fill('');
  await page.getByTestId('salva').click();
  await expect(page.getByTestId('riepilogo-errori')).toBeFocused();
  await expect(page.getByTestId('riepilogo-errori').getByRole('button')).toHaveText(['Oggetto: campo obbligatorio']);
  await expect(page.locator('app-campo', { has: page.getByTestId('oggetto') })).toContainText('Oggetto: campo obbligatorio');
  expect(ctx.ordini.filter((o) => o.method === 'PUT')).toEqual([]);
  await page.getByTestId('oggetto').fill('Convegno annuale');
  await expect(page.getByTestId('riepilogo-errori')).toHaveCount(0);
  // un testo facoltativo svuotato a mano arriva al server come null
  await page.getByTestId('note').fill('provvisoria');
  await page.getByTestId('note').fill('');
  await page.getByTestId('salva').click();
  await chiudiNotifica(page, 'Ordine Missione modificata in bozza con successo');
  expect(ctx.ordini.filter((o) => o.method === 'PUT').at(-1)!.body).toMatchObject({ oggetto: 'Convegno annuale', note: null });
  // modifica in bozza: PUT senza parametri, i flag dei mezzi restano
  await page.getByTestId('note').fill('Nota aggiunta');
  await page.getByTestId('salva').click();
  await chiudiNotifica(page, 'Ordine Missione modificata in bozza con successo');
  const put = ctx.ordini.filter((o) => o.method === 'PUT').at(-1)!;
  expect(put.url.search).toBe('');
  expect(put.body).toMatchObject({ id: 2, note: 'Nota aggiunta', oggetto: 'Convegno annuale', dataInserimento: '15/10/2026', utilizzoTaxi: 'S' });

  // invio alla firma: PUT confirm=true&daValidazione=N e ritorno alla home
  await page.getByTestId('conferma').click();
  await confermaModale(page, "Si sta per confermare l'Ordine di Missione Numero: 7 del 15/10/2026");
  await chiudiNotifica(page, "Ordine di Missione confermato e inviato all'approvazione.");
  const conferma = ctx.ordini.filter((o) => o.method === 'PUT').at(-1)!;
  expect(Object.fromEntries(conferma.url.searchParams)).toEqual({ confirm: 'true', daValidazione: 'N' });
  await expect.poll(() => hash(page)).toBe('#/');
  expect(errors).toEqual([]);
});

test('modifiche non salvate: uscendo si chiede conferma; dopo il salvataggio o senza modifiche si esce subito', async ({ page }) => {
  const errors = collectErrors(page);
  await backendOrdine(page, ORDINE_INS);
  await loginAndOpen(page, '/ordine-missione/2');
  await expect(page.getByTestId('destinazione')).toHaveValue('Milano');

  // senza modifiche (i dati arrivano dal server e dalle ricerche a cascata) si esce senza domande
  await page.getByTestId('taxi').click();
  await expect.poll(() => hash(page)).toBe('#/ordine-missione/taxi/2/N');
  await page.goBack();
  await expect(page.getByTestId('destinazione')).toHaveValue('Milano');

  // con una modifica: "Resta sulla pagina" tiene i dati scritti
  await page.getByTestId('destinazione').fill('Torino');
  await page.getByTestId('taxi').click();
  await expect(modal(page)).toContainText('Hai fatto delle modifiche');
  await modal(page).getByRole('button', { name: 'Resta sulla pagina' }).click();
  await expect(page.locator('cdk-dialog-container')).toHaveCount(0);
  expect(await hash(page)).toBe('#/ordine-missione/2');
  await expect(page.getByTestId('destinazione')).toHaveValue('Torino');

  // "Esci senza salvare" lascia la pagina
  await page.getByTestId('taxi').click();
  await modal(page).getByRole('button', { name: 'Esci senza salvare' }).click();
  await expect.poll(() => hash(page)).toBe('#/ordine-missione/taxi/2/N');

  // dopo il salvataggio non c'e' niente da perdere
  await page.goBack();
  await page.getByTestId('destinazione').fill('Torino');
  await page.getByTestId('salva').click();
  await chiudiNotifica(page, 'Ordine Missione modificata in bozza con successo');
  await page.getByTestId('taxi').click();
  await expect.poll(() => hash(page)).toBe('#/ordine-missione/taxi/2/N');
  await expect(page.locator('cdk-dialog-container')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('vai ai mezzi e ai dettagli di spesa con la modalita della rotta', async ({ page }) => {
  await backendOrdine(page, ORDINE_INS);
  await loginAndOpen(page, '/ordine-missione/2');
  await page.getByTestId('taxi').click();
  await expect.poll(() => hash(page)).toBe('#/ordine-missione/taxi/2/N');
  await page.goBack();
  await page.getByTestId('dettagli-spesa').click();
  // date in "aaaa-mm-ggThh:mm:ss": il testo di una Date ha parentesi ("(Coordinated Universal Time)") che il router
  // di Angular legge come uscite secondarie, e la modalita' N si perdeva (niente pulsante "Aggiungi")
  await expect.poll(() => hash(page)).toBe('#/ordine-missione/ordine-missione-dettagli/2/N/2026-11-20T08:00:00/2026-11-20T19:00:00');
  const dettagli = page.locator('app-ordine-dettagli');
  await expect(dettagli.getByTestId('aggiungi')).toBeVisible();
});

test('eliminazione dell ordine in bozza', async ({ page }) => {
  const { ctx } = await backendOrdine(page, ORDINE_INS);
  await loginAndOpen(page, '/ordine-missione/2');
  await page.getByTestId('elimina').click();
  await confermaModale(page, "Confermi l'eliminazione dell'Ordine di Missione Numero: 7 del 15/10/2026?");
  await expect.poll(() => ctx.ordini.some((o) => o.method === 'DELETE' && o.url.pathname.endsWith('/api/rest/ordineMissione/2'))).toBe(true);
  await expect.poll(() => hash(page)).toBe('#/');
});

test('ordine inviato in firma: CUP, note, presidenza e importo presunto bloccati; "Chiudi" in basso a sinistra', async ({ page }) => {
  const validatore = { ...ACCOUNT, uoForUsersSpecial: [{ codice_uo: '000123', ordine_da_validare: 'S' }] };
  await backendOrdine(page, { ...ORDINE_INS, stato: 'CON', statoFlusso: 'INS' }, { account: validatore });
  await loginAndOpen(page, '/ordine-missione/2/S');
  await expect(page.getByTestId('stato-ordine')).toContainText('2026/7');
  await expect(page.getByTestId('cup')).toBeDisabled();
  await expect(page.getByTestId('note-segreteria')).toBeDisabled();
  await expect(page.getByTestId('importo-presunto')).toBeDisabled();
  await expect(page.getByTestId('presidenza').locator('input')).toBeDisabled();
  // "Chiudi" fuori dalle sezioni, primo pulsante del piede
  await expect(page.locator('.sezione [data-testid="chiudi"]')).toHaveCount(0);
  await expect(page.locator('.ordine__piede > :first-child')).toHaveAttribute('data-testid', 'chiudi');
});

test('ordine in bozza: CUP, presidenza e importo presunto modificabili', async ({ page }) => {
  await backendOrdine(page, ORDINE_INS);
  await loginAndOpen(page, '/ordine-missione/2');
  await expect(page.getByTestId('stato-ordine')).toContainText('2026/7');
  await expect(page.getByTestId('importo-presunto')).toBeEnabled();
  await expect(page.getByTestId('presidenza').locator('input')).toBeEnabled();
  await expect(page.getByTestId('chiudi')).toBeVisible();
});

test('ordine firmato definitivo: sola lettura, stampa, scarica e mandato dell anticipo per il validatore', async ({ page }) => {
  const errors = collectErrors(page);
  const validatore = { ...ACCOUNT, uoForUsersSpecial: [{ codice_uo: '000123', ordine_da_validare: 'S' }] };
  const { ctx } = await backendOrdine(page, { ...ORDINE_INS, stato: 'DEF', statoFlusso: 'APP', richiestaAnticipo: 'S' }, {
    account: validatore,
    anticipo: { id: 77, importo: 300, anticipoRicevuto: null, ordineMissione: { id: 2 } },
  });
  // terzo, modalita' di pagamento, banche e mandato dalle ricerche SIGLA del ProxyService
  await page.route(/\/api\/proxy\/SIGLA\//, async (route) => {
    const proxyURL = new URL(route.request().url()).searchParams.get('proxyURL');
    if (proxyURL === 'ConsTerzoAction.json') return json(route, { elements: [{ cd_terzo: 900 }] });
    if (proxyURL === 'ConsModalitaPagamentoAction.json') return json(route, { elements: [{ cd_modalita_pag: 'BI', ds_modalita_pag: 'Bonifico', ti_pagamento: 'B' }] });
    if (proxyURL === 'ConsBancaAction.json') return json(route, { elements: [{ pg_banca: 3, ds_abicab: 'Banca', numero_conto: '1', codice_iban: 'IT60X0542811101000000123456' }] });
    if (proxyURL === 'ConsMandatoRevRestAction.json') return json(route, { elements: [{ im_pagato_incassato: 300 }] });
    return route.fallback();
  });
  await page.route(/\/api\/rest\/ordineMissione\/anticipo\/mandato/, (route) => json(route, { ...route.request().postDataJSON(), statoMandato: 'DEF' }));
  await loginAndOpen(page, '/ordine-missione/2');

  await expect(page.getByTestId('destinazione')).toBeDisabled();
  await expect(page.getByTestId('salva')).toHaveCount(0);
  await expect(page.getByTestId('stampa')).toHaveAttribute('href', /printOrdineMissione\?idMissione=2$/);
  await expect(page.getByTestId('scarica')).toHaveAttribute('href', /zipDocumentiOrdineMissione\?idMissione=2$/);

  const mandato = page.getByTestId('sezione-mandato');
  await expect(mandato).toBeVisible();
  await scegli(page.getByTestId('mandato-modpag'), 'Bonifico');
  // una sola banca: proposta in automatico
  await expect(page.getByTestId('mandato-banca')).toHaveValue(/IT60X0542811101000000123456/);
  await page.getByTestId('mandato-ricevuto').locator('input').check();
  await page.getByTestId('mandato-anno').fill('2026');
  await page.getByTestId('mandato-numero').fill('12');
  await page.getByTestId('mandato-salva').click();
  await chiudiModale(page, "Verificare l'esistenza del mandato");
  await page.getByTestId('mandato-verifica').click();
  await expect(page.getByTestId('mandato-importo')).toHaveValue('300');
  await page.getByTestId('mandato-salva').click();
  await confermaModale(page, 'Si stanno salvando i dati del mandato');
  await chiudiNotifica(page, 'Dati del mandato salvati.');
  await expect(page.getByTestId('mandato-salva')).toHaveCount(0);
  expect(ctx.ordini.length).toBe(0);
  expect(errors).toEqual([]);
});

test('competenza: la UO compare solo dopo il CDS, "Dettagli spese presunte" sta sempre sotto la UO', async ({ page }) => {
  const errors = collectErrors(page);
  await backendOrdine(page, ORDINE_INS);
  await loginAndOpen(page, '/ordine-missione/2');

  const cds = page.getByTestId('cds-competenza');
  const uo = page.getByTestId('uo-competenza');
  const dettagli = page.getByTestId('dettagli-spesa');
  // senza CDS di competenza non c'e' la UO; il pulsante dei dettagli sta subito sotto il CDS
  await expect(cds).toHaveValue('');
  await expect(uo).toHaveCount(0);
  await expect(dettagli).toBeVisible();
  const seguePrima = (prima: string) =>
    page.evaluate(
      (id) => document.querySelector(`[data-testid="${id}"]`)!.closest('app-ricerca-select')!.nextElementSibling!.querySelector('[data-testid="dettagli-spesa"]') !== null,
      prima,
    );
  expect(await seguePrima('cds-competenza')).toBe(true);

  // scelto il CDS compare la UO (una sola UO possibile: viene scelta da sola) e i dettagli scendono sotto di lei
  await scegli(cds, '000 Sede centrale');
  await expect(uo).toBeVisible();
  await expect(uo).toHaveValue('000.123 Reparto epidemiologia');
  expect(await seguePrima('uo-competenza')).toBe(true);
  const y = async (id: string) => (await page.getByTestId(id).boundingBox())!.y;
  expect(await y('cds-competenza')).toBeLessThan(await y('uo-competenza'));
  expect(await y('uo-competenza')).toBeLessThan(await y('dettagli-spesa'));

  // togliendo il CDS si toglie anche la UO e i dettagli tornano sotto il CDS
  await page.locator('app-ricerca-select:has([data-testid="cds-competenza"])').getByRole('button', { name: 'Svuota' }).click();
  await expect(cds).toHaveValue('');
  await expect(uo).toHaveCount(0);
  expect(await seguePrima('cds-competenza')).toBe(true);
  expect(errors).toEqual([]);
});
