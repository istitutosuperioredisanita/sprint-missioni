import { expect, Page, test } from '@playwright/test';

import { loginAndOpen, mockBackend, TEST_ORDINI } from './mock-backend';
import { backendOrdine, ORDINE_INS } from './ordine-mock';

/** Layout per telefono (larghezza 390): niente scorrimento orizzontale della pagina, elenchi a schede. */
test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

const larghezzaPagina = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

test('telefono: elenco ordini a schede "etichetta: valore", la riga apre l\'ordine', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('cerca').click();
  const scheda = elenco.locator('tr.mat-mdc-row').first();
  await expect(scheda).toBeVisible();
  // intestazioni nascoste: ogni cella mostra la sua etichetta
  await expect(elenco.locator('tr.mat-mdc-header-row')).toBeHidden();
  const cella = scheda.locator('td.mat-mdc-cell').first();
  expect(await cella.evaluate((td) => getComputedStyle(td, '::before').content)).toBe('"Anno"');
  expect(await cella.evaluate((td) => getComputedStyle(td).display)).toBe('grid');
  // la scheda sta tutta nello schermo e tutte le colonne sono visibili
  const box = (await scheda.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(await larghezzaPagina(page)).toBe(390);
  // i pulsanti della barra non vanno a capo nel testo
  const excel = elenco.getByTestId('excel');
  expect((await excel.boundingBox())!.height).toBeLessThan(44);
  await scheda.locator('td.mat-mdc-cell').first().click();
  await expect(page).toHaveURL(new RegExp(`#/ordine-missione/${TEST_ORDINI[0].id}`));
});

test('telefono: informazioni anagrafiche in una colonna con etichette allineate; nessuna pagina esce dallo schermo', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const etichette = page.locator('app-info-account dt');
  await expect(etichette).toHaveCount(6);
  const x = await etichette.evaluateAll((dts) => dts.map((d) => Math.round(d.getBoundingClientRect().left)));
  expect(new Set(x).size).toBe(1);
  const valori = await page.locator('app-info-account dd').evaluateAll((dds) => dds.map((d) => Math.round(d.getBoundingClientRect().left)));
  expect(new Set(valori).size).toBe(1);
  for (const rotta of ['/', '/elenco-ordini-missione', '/elenco-rimborsi-missione', '/autoPropria', '/datiPatente', '/manual', '/settings', '/faq']) {
    await page.evaluate((r) => (location.hash = '#' + r), rotta);
    await page.waitForLoadState('networkidle');
    expect(await larghezzaPagina(page), rotta).toBe(390);
  }
});

test('desktop: l\'elenco resta una tabella con intestazioni', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('cerca').click();
  await expect(elenco.locator('tr.mat-mdc-header-row')).toBeVisible();
  expect(await elenco.locator('td.mat-mdc-cell').first().evaluate((td) => getComputedStyle(td).display)).toBe('table-cell');
});

/** Apre una sottopagina dell'ordine dalla home, con il dipendente di lavoro in sessione e i servizi SIGLA simulati. */
async function apriDaHome(page: Page, route: string) {
  await page.evaluate((r) => {
    const w = window as any;
    const inj = w.missioni;
    const proxy = inj.get('ProxyService');
    proxy.getTipiSpesa = () => Promise.resolve({ data: { elements: [] } });
    proxy.getTipiPasto = () => Promise.resolve({ data: { elements: [] } });
    proxy.getRimborsoKm = () => Promise.resolve({ data: { elements: [{ indennita_chilometrica: 0.35 }] } });
    inj.get('sessione').storageSet('accountWork', { ...inj.get('sessione').storageGet('account'), comuneNascita: 'ROMA' });
    location.hash = `#${r}`;
  }, route);
}

/** Pulsanti del piede: a tutta larghezza (due colonne), alti almeno 44px, "Chiudi" da solo sulla prima riga. */
async function piedeDaTelefono(page: Page, piede: string) {
  const pulsanti = page.locator(`${piede} > button`);
  const box = await pulsanti.evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().toJSON() as DOMRect));
  expect(box.length).toBeGreaterThan(0);
  for (const b of box) {
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(b.width).toBeGreaterThan(140);
    expect(b.right).toBeLessThanOrEqual(390);
  }
  if (box.length > 1) expect(box[1].top).toBeGreaterThan(box[0].bottom - 1);
}

test('telefono: ordine di missione senza scorrimento, richieste una per riga, pulsanti grandi; niente nastro "Development"', async ({ page }) => {
  await backendOrdine(page, ORDINE_INS);
  await loginAndOpen(page, '/ordine-missione/2');
  const ordine = page.locator('app-ordine-missione');
  await ordine.locator('mat-form-field').first().waitFor();
  await page.waitForLoadState('networkidle');
  expect(await larghezzaPagina(page)).toBe(390);
  await expect(page.locator('.development')).toBeHidden();
  const richieste = await ordine.locator('.azioni > button').evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().width));
  expect(richieste.length).toBe(4);
  for (const w of richieste) expect(w).toBeGreaterThan(280);
  await piedeDaTelefono(page, 'app-ordine-missione .ordine__piede');
  // i campi hanno il testo a 16px (Safari su iPhone non ingrandisce la pagina al tocco)
  expect(await ordine.locator('input.mat-mdc-input-element').first().evaluate((i) => getComputedStyle(i).fontSize)).toBe('16px');
});

test('telefono: rimborso senza scorrimento orizzontale, con i pulsanti del piede grandi', async ({ page }) => {
  await backendOrdine(page, { ...ORDINE_INS, stato: 'DEF', statoFlusso: 'APP' }, { rimborso: null, anticipo: null });
  await loginAndOpen(page, '/rimborso-missione');
  await page.locator('app-rimborso-missione mat-form-field').first().waitFor();
  await page.waitForLoadState('networkidle');
  expect(await larghezzaPagina(page)).toBe(390);
  await page.keyboard.press('Escape');
  await piedeDaTelefono(page, 'app-rimborso-missione .ordine__piede');
});

test('telefono: dettagli spese e mezzi di trasporto restano nello schermo, con i pulsanti del piede grandi', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/');
  for (const [rotta, pagina, piede] of [
    ['/ordine-missione/ordine-missione-dettagli/2/N/2026-10-20T08:00:00/2026-10-22T19:00:00', 'app-ordine-dettagli', '.dettagli__piede'],
    ['/rimborso-missione/rimborso-missione-dettagli/3/N/2026-10-20T08:00:00/2026-10-22T19:00:00', 'app-rimborso-dettagli', '.dettagli__piede'],
    ['/ordine-missione/taxi/2/N', 'app-taxi-ordine', '.mezzo__piede'],
    ['/ordine-missione/auto-propria/2/N', 'app-auto-propria-ordine', '.mezzo__piede'],
    ['/ordine-missione/autoNoleggio/2/N', 'app-auto-noleggio-ordine', '.mezzo__piede'],
  ] as const) {
    await apriDaHome(page, rotta);
    await page.locator(`${pagina} h2`).first().waitFor();
    await page.waitForLoadState('networkidle');
    expect(await larghezzaPagina(page), rotta).toBe(390);
    await piedeDaTelefono(page, `${pagina} ${piede}`);
  }
});
