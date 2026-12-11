import { expect, Page, test } from '@playwright/test';

import { loginAndOpen, mockBackend, TEST_ORDINI, TEST_RIMBORSI } from './mock-backend';

/** Elenchi: ordini, rimborsi, ordini da rendere definitivi. */

function collectErrors(page: Page) {
  const errors: string[] = [];
  const ignored = [/apps\.cnr\.it/, /Failed to load resource/];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !ignored.some((re) => re.test(msg.text()))) errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

const lastUrl = (urls: URL[], re: RegExp) => [...urls].reverse().find((u) => re.test(u.pathname));

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

test('elenco ordini: filtri in gg/mm/aaaa, risultati ordinati e paginati, apertura dell\'ordine', async ({ page }) => {
  const errors = collectErrors(page);
  const calls = await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');

  const elenco = page.locator('app-elenco-ordini');
  await expect(elenco.getByRole('heading', { name: 'Informazioni anagrafiche' })).toBeVisible();
  await elenco.getByTestId('anno').fill('2026');
  await elenco.getByTestId('daData').fill('01/10/2026');
  await elenco.getByTestId('aData').fill('30/11/2026');
  await elenco.getByTestId('cerca').click();

  await expect(elenco.getByTestId('conteggio')).toHaveText('2 risultati');
  const url = lastUrl(calls.state.urls, /ordiniMissione\/list$/)!;
  expect(url.searchParams.get('anno')).toBe('2026');
  expect(url.searchParams.get('daData')).toBe('01/10/2026');
  expect(url.searchParams.get('aData')).toBe('30/11/2026');
  // i parametri vuoti non vengono inviati
  expect(url.searchParams.has('cup')).toBe(false);
  expect(url.searchParams.has('user')).toBe(false);

  const righe = elenco.locator('tr.mat-mdc-row');
  await expect(righe).toHaveCount(2);
  await expect(righe.first()).toContainText('Milano');
  await expect(righe.first()).toContainText('20/11/2026 08:00');
  // utente normale: le colonne uid e UO sono nascoste
  await expect(elenco.locator('th', { hasText: 'Utente' })).toHaveCount(0);

  await righe.filter({ hasText: 'Bruxelles' }).locator('td').nth(1).click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#/ordine-missione/${TEST_ORDINI[1].id}`);
  expect(errors.filter((e) => !/ordine-missione/.test(e))).toEqual([]);
});

test('elenco ordini: tornando con "Chiudi" filtri e ricerca vengono ripristinati', async ({ page }) => {
  const calls = await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('anno').fill('2025');
  await elenco.getByTestId('cerca').click();
  await elenco.locator('tr.mat-mdc-row').first().locator('td').nth(1).click();
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('#/ordine-missione/');

  // "Chiudi" della pagina dell'ordine chiede il ripristino dei filtri e torna all'elenco
  await page.locator('app-ordine-missione').getByTestId('chiudi').click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/elenco-ordini-missione');
  await expect(page.locator('app-elenco-ordini').getByTestId('anno')).toHaveValue('2025');
  await expect(page.locator('app-elenco-ordini').getByTestId('conteggio')).toHaveText('2 risultati');
  expect(lastUrl(calls.state.urls, /ordiniMissione\/list$/)!.searchParams.get('anno')).toBe('2025');

  // senza "Chiudi" (menu) l'elenco riparte vuoto
  await page.evaluate(() => (location.hash = '#/'));
  await page.evaluate(() => (location.hash = '#/elenco-ordini-missione'));
  await expect(page.locator('app-elenco-ordini').getByTestId('anno')).toHaveValue('');
  await expect(page.locator('app-elenco-ordini').getByTestId('conteggio')).toHaveCount(0);
});

test('elenco ordini: filtro "Stati" usa l\'elenco dedicato, nessun risultato mostra il messaggio', async ({ page }) => {
  const calls = await mockBackend(page, { ordini: [] });
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');

  await elenco.getByTestId('statoFlusso').click();
  await page.getByRole('option', { name: 'Da approvare' }).click();
  await elenco.getByTestId('cerca').click();
  await expect(elenco.getByText('Non esistono Ordini di Missione')).toBeVisible();
  expect(calls).toContain('GET /api/rest/ordiniMissione/listDaApprovare');
});

test('elenco ordini: stampa PDF ed esportazione Excel', async ({ page }) => {
  const errors = collectErrors(page);
  const calls = await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('cerca').click();

  const pdf = page.waitForEvent('download');
  await elenco.locator('tr.mat-mdc-row').first().getByRole('button').click();
  expect((await pdf).suggestedFilename()).toBe('stampa.pdf');
  const stampa = lastUrl(calls.state.urls, /printOrdineMissione$/)!;
  expect(stampa.searchParams.get('idMissione')).toBe(String(TEST_ORDINI[0].id));
  // niente token nella URL: il backend riconosce l'utente dal cookie HttpOnly del login
  expect(stampa.searchParams.get('token')).toBeNull();

  const xlsx = page.waitForEvent('download');
  await elenco.getByTestId('excel').click();
  expect((await xlsx).suggestedFilename()).toMatch(/^ElencoOrdiniMissione_\d{8}\.xlsx$/);
  expect(errors).toEqual([]);
});

test('elenco rimborsi: ricerca con i filtri dell\'ordine collegato e apertura del rimborso', async ({ page }) => {
  const errors = collectErrors(page);
  const calls = await mockBackend(page);
  await loginAndOpen(page, '/elenco-rimborsi-missione');
  const elenco = page.locator('app-elenco-rimborsi');

  await elenco.getByLabel('Anno Ordine').fill('2026');
  await elenco.getByTestId('cerca').click();
  await expect(elenco.getByTestId('conteggio')).toHaveText('1 risultato');
  expect(lastUrl(calls.state.urls, /rimborsoMissione\/list$/)!.searchParams.get('annoOrdine')).toBe('2026');

  await elenco.locator('tr.mat-mdc-row').first().locator('td').nth(1).click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#/rimborso-missione/${TEST_RIMBORSI[0].id}`);
  expect(errors.filter((e) => !/rimborso-missione/.test(e))).toEqual([]);
});

test('ordini da rendere definitivi: apre l\'ordine in modalita\' D, senza stampa ne\' Excel', async ({ page }) => {
  const errors = collectErrors(page);
  const calls = await mockBackend(page);
  await loginAndOpen(page, '/ordini-missione-da-rendere-definitivi');
  const elenco = page.locator('app-ordini-da-rendere-definitivi');

  await elenco.getByTestId('cerca').click();
  await expect(elenco.getByTestId('conteggio')).toHaveText('2 risultati');
  expect(calls).toContain('GET /api/rest/ordiniMissione/listToFinal');
  await expect(elenco.getByTestId('excel')).toHaveCount(0);
  await expect(elenco.locator('th', { hasText: 'Utente' })).toHaveCount(1);

  await elenco.locator('tr.mat-mdc-row').first().locator('td').nth(1).click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#/ordine-missione/${TEST_ORDINI[0].id}/D`);
  expect(errors.filter((e) => !/ordine-missione/.test(e))).toEqual([]);
});

test('ordini da rendere definitivi: "Chiudi" riporta a quell\'elenco con i filtri e la ricerca di prima', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/ordini-missione-da-rendere-definitivi');
  const elenco = page.locator('app-ordini-da-rendere-definitivi');
  await elenco.getByTestId('anno').fill('2025');
  await elenco.getByTestId('cerca').click();
  await expect(elenco.getByTestId('conteggio')).toHaveText('2 risultati');
  await elenco.locator('tr.mat-mdc-row').first().locator('td').nth(1).click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#/ordine-missione/${TEST_ORDINI[0].id}/D`);

  await page.locator('app-ordine-missione').getByTestId('chiudi').click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/ordini-missione-da-rendere-definitivi');
  const dopo = page.locator('app-ordini-da-rendere-definitivi');
  await expect(dopo.getByTestId('anno')).toHaveValue('2025');
  await expect(dopo.getByTestId('conteggio')).toHaveText('2 risultati');
});

test('"Chiudi" torna all\'elenco anche dopo altri spostamenti nel documento', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('anno').fill('2025');
  await elenco.getByTestId('cerca').click();
  await elenco.locator('tr.mat-mdc-row').first().locator('td').nth(1).click();
  const documento = await page.evaluate(() => location.hash);
  expect(documento).toContain('#/ordine-missione/');
  // ci si sposta in altre pagine e si torna al documento: la cronologia del browser e' piu' lunga
  await page.evaluate(() => (location.hash = '#/faq'));
  await page.evaluate((h) => (location.hash = h), documento);
  await expect(page.locator('app-ordine-missione')).toBeVisible();

  await page.locator('app-ordine-missione').getByTestId('chiudi').click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/elenco-ordini-missione');
  await expect(page.locator('app-elenco-ordini').getByTestId('anno')).toHaveValue('2025');
  await expect(page.locator('app-elenco-ordini').getByTestId('conteggio')).toHaveText('2 risultati');
});

test('elenco ordini: i filtri di stato si escludono, "anticipo effettuato" segue la richiesta, "Azzera" riporta ai valori di partenza', async ({ page }) => {
  const calls = await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  const scegli = async (testid: string, voce: string) => {
    await elenco.getByTestId(testid).click();
    await page.getByRole('option', { name: voce, exact: true }).click();
    await expect(page.getByRole('listbox')).toHaveCount(0);
  };

  // "Stati" su un valore diverso da Tutti azzera il filtro sui rimborsi, e viceversa (che nasconde "Stati")
  await scegli('statoOrdine', 'Tutti');
  await scegli('statoFlusso', 'Da confermare');
  await expect(elenco.getByTestId('statoOrdine')).not.toContainText('Tutti');
  await scegli('statoOrdine', 'Da Rimborsare');
  await expect(elenco.getByTestId('statoFlusso')).toHaveCount(0);
  await elenco.getByTestId('cerca').click();
  let url = lastUrl(calls.state.urls, /ordiniMissione\//)!;
  expect(url.pathname).toMatch(/ordiniMissione\/list$/); // stato annullato: elenco normale, non quello dedicato
  expect(url.searchParams.get('giaRimborsato')).toBe('N');

  // "Anticipo effettuato" compare solo con la richiesta di anticipo e si toglie insieme a lei
  const richiesta = elenco.getByRole('checkbox', { name: 'Richiesta anticipo' });
  await richiesta.check();
  const effettuato = elenco.getByRole('checkbox', { name: 'Anticipo effettuato' });
  await effettuato.check();
  await richiesta.uncheck();
  await expect(effettuato).toHaveCount(0);
  await richiesta.check();
  await expect(elenco.getByRole('checkbox', { name: 'Anticipo effettuato' })).not.toBeChecked();

  // "Azzera": campi vuoti, spunte tolte, "Stati" di nuovo visibile su "Tutti"
  await elenco.getByTestId('anno').fill('2024');
  await elenco.getByTestId('azzera').click();
  await expect(elenco.getByTestId('anno')).toHaveValue('');
  await expect(richiesta).not.toBeChecked();
  await expect(elenco.getByTestId('statoFlusso')).toContainText('Tutti');
  await elenco.getByTestId('cerca').click();
  url = lastUrl(calls.state.urls, /ordiniMissione\/list$/)!;
  expect(url.searchParams.has('anno')).toBe(false);
  expect(url.searchParams.has('giaRimborsato')).toBe(false);
});

test('elenco rimborsi: con gli annullati il filtro "Stati" sparisce e torna su "Tutti"', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-rimborsi-missione');
  const elenco = page.locator('app-elenco-rimborsi');
  await elenco.getByTestId('statoFlusso').click();
  await page.getByRole('option', { name: 'Da approvare' }).click();
  const annullati = elenco.getByRole('checkbox', { name: /annullat/i });
  await annullati.check();
  await expect(elenco.getByTestId('statoFlusso')).toHaveCount(0);
  await annullati.uncheck();
  await expect(elenco.getByTestId('statoFlusso')).toContainText('Tutti');
});
