import { expect, Page, test } from '@playwright/test';

import { chiudiNotifica, loginAndOpen, mockBackend, TEST_ORDINE, TEST_RIMBORSO } from './mock-backend';

/** Dettagli delle spese presunte dell'ordine e delle spese del rimborso. */

function collectErrors(page: Page) {
  const errors: string[] = [];
  const ignored = [/apps\.cnr\.it/, /Failed to load resource/];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !ignored.some((re) => re.test(msg.text()))) errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

const modal = (page: Page) => page.locator('mat-dialog-container').last();

async function confermaModale(page: Page, testo: RegExp | string) {
  await expect(modal(page)).toContainText(testo);
  await modal(page).getByRole('button', { name: 'Conferma' }).click();
  // l'esito positivo dell'operazione e' una notifica, non un'altra finestra
  await expect(page.locator('mat-dialog-container')).toHaveCount(0);
}

async function chiudiModale(page: Page, testo: RegExp | string) {
  await expect(modal(page)).toContainText(testo);
  await modal(page).getByTestId('chiudi-messaggio').click();
  await expect(page.locator('mat-dialog-container')).toHaveCount(0);
}

const corpo = (calls: { state: { bodies: { method: string; path: string; body: unknown }[] } }, metodo: string, re: RegExp) =>
  [...calls.state.bodies].reverse().find((b) => b.method === metodo && re.test(b.path))?.body as Record<string, any>;

const TIPI = [
  { cd_ti_spesa: 'ALB', ds_ti_spesa: 'Albergo', fl_alloggio: true, fl_giustificativo_richiesto: true },
  { cd_ti_spesa: 'PAS', ds_ti_spesa: 'Pasto', fl_pasto: true },
  { cd_ti_spesa: 'KM', ds_ti_spesa: 'Indennità chilometrica', fl_rimborso_km: true },
  { cd_ti_spesa: 'TRE', ds_ti_spesa: 'Treno', fl_trasporto: true, fl_ammissibile_con_rimborso: true },
];

/** Entra dalla home, sostituisce i servizi SIGLA del ProxyService (registrando le chiamate) e apre la pagina. */
async function apri(page: Page, route: string) {
  await loginAndOpen(page, '/');
  await page.evaluate(
    ({ r, tipi }) => {
      const w = window as any;
      const injector = w.missioni;
      const proxy = injector.get('ProxyService');
      w.__proxy = [];
      proxy.getTipiSpesa = (...a: unknown[]) => {
        w.__proxy.push(['tipiSpesa', ...a]);
        return Promise.resolve({ data: { elements: tipi } });
      };
      proxy.getTipiPasto = (...a: unknown[]) => {
        w.__proxy.push(['tipiPasto', ...a]);
        return Promise.resolve({ data: { elements: [{ cd_ti_pasto: 'PRANZO', limite_max_pasto: 22.26 }, { cd_ti_pasto: 'CENA', limite_max_pasto: 44.26 }] } });
      };
      proxy.getRimborsoKm = (...a: unknown[]) => {
        w.__proxy.push(['rimborsoKm', ...a]);
        return Promise.resolve({ data: { elements: [{ indennita_chilometrica: 0.35 }] } });
      };
      injector.get('sessione').storageSet('accountWork', { ...injector.get('sessione').storageGet('account'), comuneNascita: 'ROMA' });
      w.__nav = [];
      location.hash = `#${r}`;
    },
    { r: route, tipi: TIPI },
  );
}

const proxyCalls = (page: Page) => page.evaluate(() => (window as any).__proxy as unknown[][]);

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

const ORDINE = { ...TEST_ORDINE, nazione: 1, trattamento: 'R', importoPresunto: 300 };

test('ordine: elenco, modifica, inserimento ed eliminazione delle spese presunte', async ({ page }) => {
  const errors = collectErrors(page);
  const calls = await mockBackend(page, {
    ordine: ORDINE,
    dettagli: {
      ordine: [
        { id: 1, cdTiSpesa: 'ALB', dsTiSpesa: 'Albergo', dsSpesa: 'Hotel Centrale', importoEuro: 120, dataSpesa: '15/10/2026' },
        { id: 2, cdTiSpesa: 'TRE', dsTiSpesa: 'Treno', dsSpesa: 'Frecciarossa', importoEuro: 80.5, dataSpesa: '15/10/2026' },
      ],
      rimborso: [],
    },
  });
  await apri(page, '/ordine-missione/ordine-missione-dettagli/2/N/2026-10-20T08:00:00/2026-10-22T19:00:00');
  const p = page.locator('app-ordine-dettagli');

  await expect(p.getByRole('heading', { level: 2 })).toContainText('ORDINE MISSIONE 7 DEL 15/10/2026 (Bruxelles) - DETTAGLI SPESE PRESUNTE');
  await expect(p.locator('app-info-account')).toContainText('Rossi Mario');
  await expect(p.getByTestId('riga')).toHaveCount(2);
  await expect(p.getByTestId('riga').first()).toContainText('ALB');
  await expect(p.getByTestId('totale')).toHaveText('200,50 €');

  // modifica: tipi di spesa per nazione e trattamento, il tipo scelto aggiorna i dati della spesa
  await p.getByTestId('riga').nth(1).getByTestId('modifica').click();
  const r = p.getByTestId('riga-modifica');
  await expect(r.getByTestId('tipo-spesa')).toContainText('Treno');
  expect(await proxyCalls(page)).toContainEqual(['tipiSpesa', undefined, undefined, 1, 'R']);
  await r.getByTestId('tipo-spesa').click();
  await page.getByRole('option', { name: 'Albergo' }).click();
  await r.getByTestId('importo').fill('90');
  await expect(p.getByTestId('totale')).toHaveText('210,00 €');
  await r.getByTestId('salva').click();
  await chiudiNotifica(page, 'Dettaglio spesa modificato con successo.');
  const mod = corpo(calls, 'PUT', /ordineMissione\/dettagli\/modify$/);
  expect(mod).toMatchObject({ id: 2, cdTiSpesa: 'ALB', dsTiSpesa: 'Albergo', tiCdTiSpesa: 'A', giustificativo: 'S', importoEuro: 90, ordineMissione: { id: 2 } });
  await expect(p.getByTestId('riga').nth(1)).toContainText('ALB');

  // inserimento: data odierna, euro, cambio 1 e l'ordine collegato
  await p.getByTestId('aggiungi').click();
  const n = p.getByTestId('nuova-riga');
  // tendina con la ricerca in cima: filtra senza badare a maiuscole e accenti
  await n.getByTestId('tipo-spesa').click();
  const cerca = page.getByTestId('tipo-spesa-cerca');
  await expect(cerca).toBeFocused();
  await cerca.pressSequentially('INDENNITA');
  await expect(page.getByRole('option')).toHaveCount(1);
  await expect(page.getByRole('option')).toHaveText('Indennità chilometrica');
  await cerca.fill('parola che non esiste');
  await expect(page.getByRole('option')).toHaveCount(0);
  await expect(page.locator('.tipo-spesa__vuoto')).toHaveText('Nessun risultato');
  await cerca.fill('tre');
  await page.getByRole('option', { name: 'Treno' }).click();
  await expect(n.getByTestId('tipo-spesa')).toContainText('Treno');
  // riaprendo, la ricerca e' vuota e ci sono tutti i tipi (prima il pannello deve essere chiuso: riaprirlo durante
  // l'animazione di chiusura rendeva il test instabile)
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await n.getByTestId('tipo-spesa').click();
  await expect(page.getByTestId('tipo-spesa-cerca')).toHaveValue('');
  await expect(page.getByRole('option')).toHaveCount(4);
  await page.keyboard.press('Escape');
  await n.getByTestId('ds-spesa').fill('Navetta aeroporto');
  await n.getByTestId('importo').fill('25');
  await expect(p.getByTestId('totale')).toHaveText('235,00 €');
  await n.getByTestId('salva').click();
  await expect(p.getByTestId('riga')).toHaveCount(3);
  const oggi = new Date();
  const dd = (x: number) => String(x).padStart(2, '0');
  expect(corpo(calls, 'POST', /ordineMissione\/dettagli\/create$/)).toMatchObject({
    cdTiSpesa: 'TRE', tiCdTiSpesa: 'T', ammissibileOrdine: true, dsSpesa: 'Navetta aeroporto', importoEuro: 25, cdDivisa: 'EURO', cambio: 1,
    dataSpesa: `${dd(oggi.getDate())}/${dd(oggi.getMonth() + 1)}/${oggi.getFullYear()}`, ordineMissione: { id: 2, numero: 7 },
  });

  // eliminazione con conferma
  await p.getByTestId('riga').first().getByTestId('elimina').click();
  await confermaModale(page, "Confermi l'eliminazione del dettaglio spesa presunta: Albergo?");
  await chiudiNotifica(page, 'Dettaglio spesa eliminato con successo.');
  await expect(p.getByTestId('riga')).toHaveCount(2);
  expect(calls).toContain('DELETE /api/rest/ordineMissione/dettagli/1');
  expect(errors).toEqual([]);
});

test('ordine: "Chiudi" bloccato se il totale supera l\'importo presunto, regole di modifica per stato', async ({ page }) => {
  await mockBackend(page, {
    ordine: { ...ORDINE, importoPresunto: 100 },
    dettagli: { ordine: [{ id: 1, cdTiSpesa: 'ALB', dsTiSpesa: 'Albergo', importoEuro: 150, dataSpesa: '15/10/2026' }], rimborso: [] },
  });
  await apri(page, '/ordine-missione/ordine-missione-dettagli/2/N/x/y');
  const p = page.locator('app-ordine-dettagli');
  await expect(p.getByTestId('riga')).toHaveCount(1);
  await p.getByTestId('chiudi').click();
  await chiudiModale(page, "Il totale delle spese (150,00 €) non può superare l'importo presunto (100,00 €).");
  await expect(p).toHaveCount(1);

  // validazione 'D': si modifica ma non si aggiunge o elimina
  await page.evaluate(() => (location.hash = '#/ordine-missione/ordine-missione-dettagli/2/D/x/y'));
  await expect(p.getByTestId('riga')).toHaveCount(1);
  await expect(p.getByTestId('modifica')).toHaveCount(1);
  await expect(p.getByTestId('elimina')).toHaveCount(0);
  await expect(p.getByTestId('aggiungi')).toHaveCount(0);
});

test('ordine definitivo: nessuna modifica possibile', async ({ page }) => {
  await mockBackend(page, {
    ordine: { ...ORDINE, stato: 'DEF' },
    dettagli: { ordine: [{ id: 1, cdTiSpesa: 'ALB', dsTiSpesa: 'Albergo', importoEuro: 50, dataSpesa: '15/10/2026' }], rimborso: [] },
  });
  await apri(page, '/ordine-missione/ordine-missione-dettagli/2/N/x/y');
  const p = page.locator('app-ordine-dettagli');
  await expect(p.getByTestId('riga')).toHaveCount(1);
  await expect(p.getByTestId('modifica')).toHaveCount(0);
  await expect(p.getByTestId('elimina')).toHaveCount(0);
  await expect(p.getByTestId('aggiungi')).toHaveCount(0);
});

test('ordine inviato in firma: spese presunte solo in consultazione', async ({ page }) => {
  await mockBackend(page, {
    ordine: { ...ORDINE, stato: 'CON', statoFlusso: 'INV' },
    dettagli: { ordine: [{ id: 1, cdTiSpesa: 'ALB', dsTiSpesa: 'Albergo', importoEuro: 50, dataSpesa: '15/10/2026' }], rimborso: [] },
  });
  await apri(page, '/ordine-missione/ordine-missione-dettagli/2/N/x/y');
  for (const modalita of ['N', 'S', 'D']) {
    await page.evaluate((m) => (location.hash = `#/ordine-missione/ordine-missione-dettagli/2/${m}/x/y`), modalita);
    const p = page.locator('app-ordine-dettagli');
    await expect(p.getByTestId('riga')).toHaveCount(1);
    await expect(p.getByTestId('modifica')).toHaveCount(0);
    await expect(p.getByTestId('elimina')).toHaveCount(0);
    await expect(p.getByTestId('aggiungi')).toHaveCount(0);
  }
});

const RIMBORSO_ROUTE = '/rimborso-missione/rimborso-missione-dettagli/31/N/2026-11-20T08:00:00/2026-11-22T19:00:00';

test('rimborso: inserimento con data, tipo pasto, indennità km e spunte', async ({ page }) => {
  const errors = collectErrors(page);
  const calls = await mockBackend(page, {
    impegni: [{ id: 5, esercizioOriginaleObbligazione: 2026, pgObbligazione: 123, voce: '13096', dsVoce: 'Missioni' }],
    dettagli: { ordine: [], rimborso: [{ id: 41, dataSpesa: '20/11/2026', cdTiSpesa: 'ALB', dsTiSpesa: 'Albergo', dsSpesa: 'Hotel', importoEuro: 100, flSpesaAnticipata: 'S', flSpesaTracciata: 'N' }] },
  });
  await apri(page, RIMBORSO_ROUTE);
  const p = page.locator('app-rimborso-dettagli');
  await expect(p.getByRole('heading', { level: 2 })).toContainText('RIMBORSO MISSIONE 12 DEL 25/11/2026 (Parigi) - DETTAGLI SPESE');
  await expect(p.getByTestId('riga')).toContainText('20/11/2026');
  await expect(p.getByTestId('riga')).toContainText('Spesa Anticipata dall\'ente:Sì');
  await expect(p.getByTestId('totale')).toHaveText('100,00 €');
  await expect(p.getByTestId('totale-non-anticipati')).toHaveText('0,00 €');

  await p.getByTestId('aggiungi').click();
  const n = p.getByTestId('nuova-riga');
  // il tipo di spesa si sceglie dopo la data (tipi validi alla data)
  await expect(n.getByTestId('tipo-spesa')).toHaveAttribute('aria-disabled', 'true');
  await n.getByTestId('data').fill('21/11/2026');
  await n.getByTestId('data').blur();
  await expect(n.getByTestId('tipo-spesa')).toHaveAttribute('aria-disabled', 'false');
  expect(await proxyCalls(page)).toContainEqual(['tipiSpesa', 52, '21/11/2026', 1, 'R']);

  // pasto: compare il tipo di pasto con il limite di spesa
  await n.getByTestId('tipo-spesa').click();
  await page.getByRole('option', { name: 'Pasto' }).click();
  await n.getByTestId('tipo-pasto').click();
  await page.getByRole('option', { name: /CENA\s+-\s+Limite di Spesa: €\s+44.26/ }).click();
  expect(await proxyCalls(page)).toContainEqual(['tipiPasto', 52, '21/11/2026', 1]);

  // indennita' km: importo calcolato dai km, spunte nascoste e tipo pasto azzerato
  await n.getByTestId('tipo-spesa').click();
  await page.getByRole('option', { name: 'Indennità chilometrica' }).click();
  await expect(n.getByTestId('tipo-pasto')).toHaveCount(0);
  await expect(n.getByTestId('anticipata')).toHaveCount(0);
  await expect(n.getByTestId('importo')).toBeDisabled();
  await n.getByTestId('km').fill('100');
  await expect(n.getByTestId('importo')).toHaveValue('35');
  await n.getByTestId('localita').fill('Roma - Frascati');
  await n.getByTestId('ds-spesa').fill('Auto propria');
  await expect(p.getByTestId('totale')).toHaveText('135,00 €');
  await n.getByTestId('salva').click();
  await expect(p.getByTestId('riga')).toHaveCount(2);
  expect(corpo(calls, 'POST', /rimborsoMissione\/dettagli\/create$/)).toMatchObject({
    dataSpesa: '21/11/2026', cdTiSpesa: 'KM', tiCdTiSpesa: 'R', cdTiPasto: null, kmPercorsi: '100', importoEuro: 35,
    localitaSpostamento: 'Roma - Frascati', flSpesaAnticipata: 'N', flSpesaTracciata: 'N', cdDivisa: 'EURO', cambio: 1,
    idRimborsoImpegni: 5, pgObbligazione: 123, rimborsoMissione: { id: 31 },
  });
  await expect(p.getByTestId('totale-non-anticipati')).toHaveText('35,00 €');

  // spunte: messaggio informativo
  await p.getByTestId('aggiungi').click();
  await p.getByTestId('nuova-riga').getByTestId('tracciata').click();
  await chiudiModale(page, 'strumenti di pagamento tracciabili');
  await p.getByTestId('nuova-riga').getByTestId('anticipata').click();
  await chiudiModale(page, "sostenuta direttamente dall'Ente");
  await p.getByTestId('nuova-riga').getByTestId('annulla').click();
  await expect(p.getByTestId('nuova-riga')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('rimborso: modifica con ricalcolo dei km, allegati ed eliminazione', async ({ page }) => {
  const errors = collectErrors(page);
  const calls = await mockBackend(page, {
    dettagli: {
      ordine: [],
      rimborso: [
        { id: 41, dataSpesa: '20/11/2026', cdTiSpesa: 'KM', dsTiSpesa: 'Indennità chilometrica', importoEuro: 17.5, kmPercorsi: 50, localitaSpostamento: 'Roma', flSpesaAnticipata: 'N', flSpesaTracciata: 'N' },
        { id: 42, dataSpesa: '21/11/2026', cdTiSpesa: 'ALB', dsTiSpesa: 'Albergo', dsSpesa: 'Hotel', importoEuro: 100, flSpesaAnticipata: 'N', flSpesaTracciata: 'N' },
      ],
    },
    allegatiDettagli: { '42': [{ id: 'f-1', nomeFile: 'fattura-hotel.pdf', idMissione: 42 }] },
  });
  await apri(page, RIMBORSO_ROUTE);
  const p = page.locator('app-rimborso-dettagli');
  await expect(p.getByTestId('riga')).toHaveCount(2);

  // modifica della riga km: data e tipo bloccati, importo ricalcolato con l'indennita' alla data della spesa
  await p.getByTestId('riga').first().getByTestId('modifica').click();
  const r = p.getByTestId('riga-modifica');
  await expect(r.getByTestId('km')).toBeVisible();
  await expect(r.getByTestId('importo')).toBeDisabled();
  await r.getByTestId('km').fill('80');
  await expect(r.getByTestId('importo')).toHaveValue('28');
  expect(await proxyCalls(page)).toContainEqual(['rimborsoKm', 'P', '20/11/2026', 1]);
  await r.getByTestId('salva').click();
  await expect(p.getByTestId('riga-modifica')).toHaveCount(0);
  const mod = corpo(calls, 'PUT', /rimborsoMissione\/dettagli\/modify$/);
  expect(mod).toMatchObject({ id: 41, kmPercorsi: '80', importoEuro: 28, rimborso: true, dataSpesa: '20/11/2026' });
  expect(mod).not.toHaveProperty('editing');
  await expect(p.getByTestId('totale')).toHaveText('128,00 €');

  // allegati del dettaglio: elenco, caricamento ed eliminazione
  const albergo = p.getByTestId('riga').nth(1);
  await albergo.getByTestId('allegati-riga').click();
  await expect(albergo.getByTestId('allegati')).toContainText('fattura-hotel.pdf');
  await albergo.getByTestId('upload').setInputFiles({ name: 'scontrino.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  await expect(albergo.getByTestId('allegati')).toContainText('scontrino.pdf');
  expect(calls.state.urls.some((u) => u.pathname.endsWith('/dettaglio/uploadAllegati') && u.searchParams.get('idDettaglioRimborso') === '42')).toBe(true);
  await albergo.getByTestId('elimina-allegato').first().click();
  await confermaModale(page, "Confermi l'eliminazione del file fattura-hotel.pdf?");
  await chiudiNotifica(page, 'Operazione Effettuata');
  await expect(albergo.getByTestId('allegati')).not.toContainText('fattura-hotel.pdf');
  const del = calls.state.urls.find((u) => u.pathname.endsWith('/api/rest/deleteAttachment'))!;
  expect(del.searchParams.get('id')).toBe('f-1');
  expect(del.searchParams.get('idRimborsoMissione')).toBe('31');
  await albergo.getByTestId('allegati-riga').click();
  await expect(albergo.getByTestId('allegati')).toHaveCount(0);

  // eliminazione con la data nel messaggio
  await albergo.getByTestId('elimina').click();
  await confermaModale(page, "Confermi l'eliminazione del dettaglio spesa: Albergo del 21/11/2026?");
  await expect(p.getByTestId('riga')).toHaveCount(1);
  expect(calls).toContain('DELETE /api/rest/rimborsoMissione/dettagli/42');
  expect(errors).toEqual([]);
});

test('rimborso in firma: solo consultazione e allegati senza caricamento', async ({ page }) => {
  await mockBackend(page, {
    rimborso: { ...TEST_RIMBORSO, stato: 'CON', stateFlows: 'FIRMA UO RIMBORSO' },
    dettagli: { ordine: [], rimborso: [{ id: 42, dataSpesa: '21/11/2026', cdTiSpesa: 'ALB', dsTiSpesa: 'Albergo', importoEuro: 100, flSpesaAnticipata: 'N' }] },
  });
  await apri(page, RIMBORSO_ROUTE);
  const p = page.locator('app-rimborso-dettagli');
  await expect(p.getByTestId('riga')).toHaveCount(1);
  await expect(p.getByTestId('modifica')).toHaveCount(0);
  await expect(p.getByTestId('aggiungi')).toHaveCount(0);
  await p.getByTestId('allegati-riga').click();
  await expect(p.getByTestId('allegati')).toContainText('Nessun Allegato Disponibile');
  await expect(p.getByTestId('upload')).toHaveCount(0);
});

test('dettagli di spesa modificabili solo in stato "Inserito" (ordine e rimborso)', async ({ page }) => {
  const riga = { id: 42, dataSpesa: '21/11/2026', cdTiSpesa: 'ALB', dsTiSpesa: 'Albergo', importoEuro: 100, flSpesaAnticipata: 'N' };
  // rimborso confermato con la firma ancora aperta: solo consultazione
  await mockBackend(page, { rimborso: { ...TEST_RIMBORSO, stato: 'CON', stateFlows: 'INSERITO' }, dettagli: { ordine: [], rimborso: [riga] } });
  await apri(page, RIMBORSO_ROUTE);
  const r = page.locator('app-rimborso-dettagli');
  await expect(r.getByTestId('riga')).toHaveCount(1);
  await expect(r.getByTestId('modifica')).toHaveCount(0);
  await expect(r.getByTestId('aggiungi')).toHaveCount(0);

  // ordine confermato (inviato in firma): nessuna modifica
  await mockBackend(page, { ordine: { ...ORDINE, stato: 'CON', stateFlows: 'INSERITO' }, dettagli: { ordine: [{ ...riga, dataSpesa: '15/10/2026' }], rimborso: [] } });
  await page.evaluate(() => (location.hash = '#/ordine-missione/ordine-missione-dettagli/2/N/x/y'));
  const oc = page.locator('app-ordine-dettagli');
  await expect(oc.getByTestId('riga')).toHaveCount(1);
  await expect(oc.getByTestId('modifica')).toHaveCount(0);
  await expect(oc.getByTestId('elimina')).toHaveCount(0);
  await expect(oc.getByTestId('aggiungi')).toHaveCount(0);
  await page.evaluate(() => (location.hash = '#/'));

  // ordine annullato: nessuna modifica
  await mockBackend(page, { ordine: { ...ORDINE, stato: 'ANN' }, dettagli: { ordine: [{ ...riga, dataSpesa: '15/10/2026' }], rimborso: [] } });
  await page.evaluate(() => (location.hash = '#/ordine-missione/ordine-missione-dettagli/2/N/x/y'));
  const o = page.locator('app-ordine-dettagli');
  await expect(o.getByTestId('riga')).toHaveCount(1);
  await expect(o.getByTestId('modifica')).toHaveCount(0);
  await expect(o.getByTestId('aggiungi')).toHaveCount(0);
});
