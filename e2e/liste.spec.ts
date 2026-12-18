import { expect, Page, test } from '@playwright/test';

import { loginAndOpen, mockBackend, TEST_ORDINI, TEST_RIMBORSI, scegli } from './mock-backend';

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
  // i filtri meno usati stanno nella parte a scomparsa, chiusa all'apertura
  const avanzati = elenco.getByTestId('filtri-avanzati');
  await expect(avanzati).toHaveAttribute('aria-expanded', 'false');
  await expect(elenco.getByTestId('daData')).toBeHidden();
  await avanzati.click();
  await expect(avanzati).toHaveAttribute('aria-expanded', 'true');
  await elenco.getByTestId('daData').fill('2026-10-01');
  await elenco.getByTestId('aData').fill('2026-11-30');
  await elenco.getByTestId('cerca').click();

  await expect(elenco.getByTestId('conteggio')).toHaveText('2 risultati');
  const url = lastUrl(calls.state.urls, /ordiniMissione\/list$/)!;
  expect(url.searchParams.get('anno')).toBe('2026');
  expect(url.searchParams.get('daData')).toBe('01/10/2026');
  expect(url.searchParams.get('aData')).toBe('30/11/2026');
  // i parametri vuoti non vengono inviati
  expect(url.searchParams.has('cup')).toBe(false);
  expect(url.searchParams.has('user')).toBe(false);
  // numero dei filtri avanzati valorizzati accanto all'interruttore, anche a parte chiusa
  await avanzati.click();
  await expect(elenco.getByTestId('filtri-avanzati-conteggio')).toHaveText('2');
  // chip dei filtri usati nella ricerca
  await expect(elenco.getByTestId('filtri-attivi').locator('li')).toHaveText([
    'Anno: 2026',
    'Da Data Inserimento: 01/10/2026',
    'A Data Inserimento: 30/11/2026',
  ]);

  const righe = elenco.locator('tr.tabella__riga');
  await expect(righe).toHaveCount(2);
  await expect(righe.first()).toContainText('Milano');
  await expect(righe.first()).toContainText('20/11/2026 08:00');
  // utente normale: le colonne uid e UO sono nascoste
  await expect(elenco.locator('th', { hasText: 'Utente' })).toHaveCount(0);

  await righe.filter({ hasText: 'Bruxelles' }).locator('td').nth(1).click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#/ordine-missione/${TEST_ORDINI[1].id}`);
  expect(errors.filter((e) => !/ordine-missione/.test(e))).toEqual([]);
});

test('elenco ordini: la X di un chip toglie il filtro e rifa\' la ricerca; tornando con "Chiudi" i filtri avanzati usati sono aperti', async ({ page }) => {
  const calls = await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('anno').fill('2026');
  await elenco.getByTestId('filtri-avanzati').click();
  await elenco.getByRole('textbox', { name: 'Codice CUP' }).fill('B12C');
  await elenco.getByRole('checkbox', { name: 'Richiesta Anticipo' }).check();
  await elenco.getByRole('checkbox', { name: 'Anticipo Effettuato' }).check();
  await elenco.getByTestId('cerca').click();
  const chip = elenco.getByTestId('filtri-attivi').locator('li');
  await expect(chip).toHaveText(['Anno: 2026', 'Codice CUP: B12C', 'Richiesta Anticipo', 'Anticipo Effettuato']);
  // il testo scritto dopo la ricerca non cambia i chip: descrivono i risultati mostrati
  await elenco.getByTestId('anno').fill('2025');
  await expect(chip.first()).toHaveText('Anno: 2026');
  await elenco.getByTestId('anno').fill('2026');

  // togliendo "Richiesta anticipo" cade anche "Anticipo effettuato"; la ricerca riparte senza
  const prima = calls.state.urls.length;
  await elenco.getByRole('button', { name: 'Rimuovi il filtro Richiesta Anticipo' }).click();
  await expect(chip).toHaveText(['Anno: 2026', 'Codice CUP: B12C']);
  await expect(elenco.getByText('Filtri attivi:')).toBeFocused();
  await expect.poll(() => calls.state.urls.length).toBeGreaterThan(prima);
  let url = lastUrl(calls.state.urls, /ordiniMissione\/list$/)!;
  expect(url.searchParams.get('cup')).toBe('B12C');
  expect(url.searchParams.has('filtroAnticipo')).toBe(false);
  await expect(elenco.getByRole('checkbox', { name: 'Richiesta Anticipo' })).not.toBeChecked();

  const primaDellaX = calls.state.urls.length;
  await elenco.getByRole('button', { name: 'Rimuovi il filtro Anno' }).click();
  await expect(chip).toHaveText(['Codice CUP: B12C']);
  await expect.poll(() => calls.state.urls.length).toBeGreaterThan(primaDellaX);
  await expect(elenco.getByTestId('anno')).toHaveValue('');
  url = lastUrl(calls.state.urls, /ordiniMissione\/list$/)!;
  expect(url.searchParams.has('anno')).toBe(false);

  // aprendo un ordine e tornando con "Chiudi" la parte avanzata e' aperta, perche' contiene un filtro usato
  await elenco.locator('tr.tabella__riga').first().locator('td').nth(1).click();
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('#/ordine-missione/');
  await page.locator('app-ordine-missione').getByTestId('chiudi').click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/elenco-ordini-missione');
  await expect(page.locator('app-elenco-ordini').getByTestId('filtri-avanzati')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('app-elenco-ordini').getByRole('textbox', { name: 'Codice CUP' })).toHaveValue('B12C');
  await expect(page.locator('app-elenco-ordini').getByTestId('filtri-attivi').locator('li')).toHaveText(['Codice CUP: B12C']);
});

test('elenco ordini: tornando con "Chiudi" filtri e ricerca vengono ripristinati', async ({ page }) => {
  const calls = await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('anno').fill('2025');
  await elenco.getByTestId('cerca').click();
  await elenco.locator('tr.tabella__riga').first().locator('td').nth(1).click();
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

  await scegli(elenco.getByTestId('statoFlusso'), 'Da approvare');
  await elenco.getByTestId('cerca').click();
  await expect(elenco.getByText('Non esistono Ordini di Missione')).toBeVisible();
  expect(calls).toContain('GET /api/rest/ordiniMissione/listDaApprovare');

  // stato vuoto: titolo, suggerimento e azioni per uscirne
  const vuoto = elenco.getByTestId('nessun-risultato');
  await expect(vuoto.getByRole('status')).toContainText('Nessun risultato');
  await expect(vuoto).toContainText('Prova a togliere qualche filtro');
  await expect(vuoto.getByTestId('vuoto-nuovo')).toHaveAttribute('href', '#/ordine-missione');
  // "Togli i filtri e cerca di nuovo": filtri ai valori di partenza, nuova ricerca sull'elenco normale
  await vuoto.getByTestId('vuoto-rimuovi-filtri').click();
  await expect(elenco.getByTestId('statoFlusso')).not.toHaveValue(/Da approvare/);
  await expect.poll(() => calls.filter((c) => c === 'GET /api/rest/ordiniMissione/list').length).toBeGreaterThan(0);
  await expect(elenco.getByTestId('nessun-risultato')).toContainText('Non ci sono ancora documenti da mostrare');
  await expect(elenco.getByTestId('vuoto-rimuovi-filtri')).toHaveCount(0);
});

test('elenco ordini: stampa PDF ed esportazione Excel', async ({ page }) => {
  const errors = collectErrors(page);
  const calls = await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('cerca').click();

  const pdf = page.waitForEvent('download');
  await elenco.locator('tr.tabella__riga').first().getByTestId('azioni-riga').click();
  await page.getByTestId('azione-stampa').click();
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

  await elenco.getByTestId('filtri-avanzati').click();
  await elenco.getByLabel('Anno Ordine').fill('2026');
  await elenco.getByTestId('cerca').click();
  await expect(elenco.getByTestId('conteggio')).toHaveText('1 risultato');
  expect(lastUrl(calls.state.urls, /rimborsoMissione\/list$/)!.searchParams.get('annoOrdine')).toBe('2026');

  await elenco.locator('tr.tabella__riga').first().locator('td').nth(1).click();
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

  await elenco.locator('tr.tabella__riga').first().locator('td').nth(1).click();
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
  await elenco.locator('tr.tabella__riga').first().locator('td').nth(1).click();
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
  await elenco.locator('tr.tabella__riga').first().locator('td').nth(1).click();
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
  const scegliStato = (testid: string, voce: string) => scegli(elenco.getByTestId(testid), voce);

  // "Stati" su un valore diverso da Tutti azzera il filtro sui rimborsi, e viceversa (che nasconde "Stati")
  await scegliStato('statoOrdine', 'Tutti');
  await scegliStato('statoFlusso', 'Da confermare');
  // nessuno stato scelto: la select resta vuota
  await expect(elenco.getByTestId('statoOrdine')).toHaveJSProperty('selectedIndex', -1);
  await scegliStato('statoOrdine', 'Da Rimborsare');
  await expect(elenco.getByTestId('statoFlusso')).toHaveCount(0);
  let richieste = calls.state.urls.length;
  await elenco.getByTestId('cerca').click();
  // la ricerca parte dopo il clic: si aspetta la sua richiesta prima di leggerla
  await expect.poll(() => calls.state.urls.slice(richieste).some((u) => /ordiniMissione\//.test(u.pathname))).toBe(true);
  let url = lastUrl(calls.state.urls, /ordiniMissione\//)!;
  expect(url.pathname).toMatch(/ordiniMissione\/list$/); // stato annullato: elenco normale, non quello dedicato
  expect(url.searchParams.get('giaRimborsato')).toBe('N');

  // "Anticipo effettuato" compare solo con la richiesta di anticipo e si toglie insieme a lei
  await elenco.getByTestId('filtri-avanzati').click();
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
  richieste = calls.state.urls.length;
  await elenco.getByTestId('cerca').click();
  await expect.poll(() => calls.state.urls.slice(richieste).some((u) => /ordiniMissione\/list/.test(u.pathname))).toBe(true);
  url = lastUrl(calls.state.urls, /ordiniMissione\/list$/)!;
  expect(url.searchParams.has('anno')).toBe(false);
  expect(url.searchParams.has('giaRimborsato')).toBe(false);
});

test('elenco rimborsi: con gli annullati il filtro "Stati" sparisce e torna su "Tutti"', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-rimborsi-missione');
  const elenco = page.locator('app-elenco-rimborsi');
  await scegli(elenco.getByTestId('statoFlusso'), 'Da approvare');
  await elenco.getByTestId('filtri-avanzati').click();
  const annullati = elenco.getByRole('checkbox', { name: /annullat/i });
  await annullati.check();
  await expect(elenco.getByTestId('statoFlusso')).toHaveCount(0);
  await annullati.uncheck();
  await expect(elenco.getByTestId('statoFlusso')).toContainText('Tutti');
});

test('elenco ordini: durante la ricerca lo scheletro della tabella prende il posto dei risultati', async ({ page }) => {
  await mockBackend(page);
  let rilascia = () => {};
  const risposta = new Promise<void>((r) => (rilascia = r));
  await page.route(/\/api\/rest\/ordiniMissione\/list(\?.*)?$/, async (route) => {
    await risposta;
    return route.fallback();
  });
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('cerca').click();
  const scheletro = elenco.getByTestId('elenco-in-caricamento');
  await expect(scheletro).toBeVisible();
  await expect(scheletro).toHaveAttribute('role', 'status');
  await expect(scheletro).toContainText('Caricamento in corso');
  // il pulsante premuto mostra la ricerca in corso
  await expect(elenco.getByTestId('cerca')).toHaveClass(/in-corso/);
  rilascia();
  await expect(scheletro).toHaveCount(0);
  await expect(elenco.locator('app-tabella-missioni')).toBeVisible();
  await expect(elenco.getByTestId('cerca')).not.toHaveClass(/in-corso/);
});

test('elenco ordini: righe per pagina e ordinamento si ricordano anche chiudendo il browser', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('cerca').click();
  await expect(elenco.locator('tr.tabella__riga')).toHaveCount(2);
  // ordinamento per numero crescente (7 prima di 12) e 20 righe per pagina
  await elenco.locator('th', { hasText: 'Numero' }).click();
  await expect(elenco.locator('tr.tabella__riga').first()).toContainText('Bruxelles');
  await elenco.getByLabel('Elementi per pagina').selectOption('20');
  const preferenze = await page.evaluate(() => JSON.parse(localStorage.getItem('missioni.preferenze') ?? '{}'));
  expect(preferenze).toEqual({ righePerPagina: 20, 'ordinamento.elenco-ordini': { id: 'numero', verso: 'asc' } });

  // nella sessione del browser non c'e' piu' niente: le preferenze stanno in localStorage, che resta chiudendo il browser
  expect(await page.evaluate(() => sessionStorage.getItem('ngStorage-rowsPerPage'))).toBeNull();

  // si esce dall'elenco e si rientra dal menu (tabella nuova, filtri non ripristinati): stesse preferenze
  await page.evaluate(() => (location.hash = '#/faq'));
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/faq');
  await page.evaluate(() => (location.hash = '#/elenco-ordini-missione'));
  const elenco2 = page.locator('app-elenco-ordini');
  await elenco2.getByTestId('cerca').click();
  await expect(elenco2.locator('th', { hasText: 'Numero' })).toHaveAttribute('aria-sort', 'ascending');
  await expect(elenco2.locator('tr.tabella__riga').first()).toContainText('Bruxelles');
  await expect(elenco2.getByLabel('Elementi per pagina')).toHaveValue('20');
});

test('elenco ordini: menu "Azioni" della riga e anteprima nel pannello laterale, da mouse e da tastiera', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page, { allegatiOrdine: [{ id: 'a1', nomeFile: 'biglietto.pdf' }] });
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('cerca').click();
  const riga = elenco.locator('tr.tabella__riga').first();
  const azioni = riga.getByTestId('azioni-riga');
  await expect(azioni).toHaveAttribute('aria-label', `Azioni per il documento ${TEST_ORDINI[0].anno}/${TEST_ORDINI[0].numero}`);

  // menu da tastiera: Invio lo apre senza aprire il documento, le frecce scorrono le voci, Esc lo chiude
  await azioni.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByTestId('menu-azioni');
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem')).toHaveText(['Anteprima', 'Apri', 'Stampa']);
  await expect(page).toHaveURL(/#\/elenco-ordini-missione$/);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(azioni).toBeFocused();

  // anteprima: intestazione con stato e percorso, dati della riga, allegati caricati dopo
  await azioni.click();
  await page.getByTestId('azione-anteprima').click();
  const anteprima = page.getByTestId('anteprima');
  await expect(anteprima.getByRole('heading', { level: 2 })).toHaveText(`${TEST_ORDINI[0].anno} / ${TEST_ORDINI[0].numero}`);
  await expect(page.getByRole('dialog')).toHaveAccessibleName(`${TEST_ORDINI[0].anno} / ${TEST_ORDINI[0].numero}`);
  await expect(anteprima.getByTestId('chip-stato')).toBeVisible();
  await expect(anteprima).toContainText(TEST_ORDINI[0].destinazione!);
  await expect(anteprima.getByText('biglietto.pdf')).toBeVisible();
  await anteprima.getByTestId('anteprima-chiudi').click();
  await expect(anteprima).toHaveCount(0);

  // Spazio sulla riga apre l'anteprima; "Apri" porta al documento
  await riga.focus();
  await page.keyboard.press('Space');
  await expect(anteprima).toBeVisible();
  await anteprima.getByTestId('anteprima-apri').click();
  await expect.poll(() => page.evaluate(() => location.hash)).toContain(`#/ordine-missione/${TEST_ORDINI[0].id}`);
  expect(errors).toEqual([]);
});
