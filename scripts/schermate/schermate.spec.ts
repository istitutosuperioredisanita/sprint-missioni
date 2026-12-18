import { test } from '@playwright/test';
import { loginAndOpen, mockBackend, TEST_ORDINI, TEST_RIMBORSI } from '../../e2e/mock-backend';
import { ACCOUNT, backendOrdine, ORDINE_INS } from '../../e2e/ordine-mock';

/**
 * Schermate delle pagine principali (computer, finestra larga 1280) per confrontare l'interfaccia prima/dopo.
 * Non fa controlli e non fa parte dei test e2e: si lancia a parte (vedi playwright.schermate.config.ts)
 *   npm run build && npm run schermate
 * Le immagini vanno in target/schermate, oppure nella cartella indicata con SHOTS=/percorso/cartella.
 */
const DIR = process.env['SHOTS'] || 'target/schermate';
test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});
const pagine: [string, string][] = [
  ['home', '/'], ['elenco-ordini', '/elenco-ordini-missione'], ['elenco-rimborsi', '/elenco-rimborsi-missione'],
  ['faq', '/faq'], ['manual', '/manual'], ['auto-propria', '/autoPropria'], ['patente', '/datiPatente'],
  ['ordine-nuovo', '/ordine-missione'], ['ordine-2', '/ordine-missione/2'], ['settings', '/settings'],
  ['annullamento-ordine', '/annullamento-ordine-missione'],
  ['annullamento-rimborso', '/annullamento-rimborso-missione'], ['password', '/password'], ['release', '/release'],
  ['taxi', '/ordine-missione/taxi/2/N'], ['anticipo', '/ordine-missione/richiesta-anticipo/2/N'],
  ['dettagli-ordine', '/ordine-missione/ordine-missione-dettagli/2/N/2026-10-20/2026-10-22'],
  ['metrics', '/metrics'], ['health', '/health'], ['configuration', '/configuration'], ['logs', '/logs'],
  ['audits', '/audits'], ['config', '/config'], ['errore', '/error'],
];
for (const w of [1280]) {
  for (const [nome, rotta] of pagine) {
    test(`shot ${nome} ${w}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 900 });
      await backendOrdine(page, ORDINE_INS, {
        ordini: TEST_ORDINI, rimborsi: TEST_RIMBORSI,
        home: { ordini: TEST_ORDINI, rimborsi: TEST_RIMBORSI },
        messaggio: 'Manutenzione programmata venerdi sera.',
        account: { ...ACCOUNT, roles: ['ROLE_USER', 'ROLE_ADMIN'] },
      });
      await loginAndOpen(page, rotta);
      await page.waitForTimeout(1500);
      if (nome.startsWith('elenco')) { const b = page.getByRole('button', { name: /cerca/i }).first(); if (await b.count()) { await b.click(); await page.waitForTimeout(800); } }
      await page.screenshot({ path: `${DIR}/${nome}-${w}.png`, fullPage: true });
    });
  }
}
test('shot login', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/#/login'); await page.waitForTimeout(1200);
  await page.screenshot({ path: `${DIR}/login-1280.png`, fullPage: true });
});
test('shot notifica', async ({ page }) => {
  await backendOrdine(page, ORDINE_INS);
  await loginAndOpen(page, '/ordine-missione/2');
  await page.waitForTimeout(1200);
  await page.evaluate(() => (window as unknown as { missioni: { get(nome: string): { ok_message(testo: string): void } } }).missioni.get('ui').ok_message('Ordine Missione modificata in bozza con successo'));
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${DIR}/notifica-1280.png` });
});
test('shot riepilogo errori', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await backendOrdine(page, { ...ORDINE_INS, importoPresunto: null });
  await loginAndOpen(page, '/ordine-missione/2');
  await page.waitForTimeout(1200);
  await page.getByTestId('oggetto').fill('');
  await page.getByTestId('salva').click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${DIR}/riepilogo-errori-1280.png` });
});
test('shot modifiche non salvate', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await backendOrdine(page, ORDINE_INS);
  await loginAndOpen(page, '/ordine-missione/2');
  await page.waitForTimeout(1200);
  await page.getByTestId('destinazione').fill('Torino');
  await page.getByTestId('taxi').click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${DIR}/modifiche-non-salvate-1280.png` });
});
test('shot filtri attivi', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await backendOrdine(page, ORDINE_INS, { ordini: TEST_ORDINI });
  await loginAndOpen(page, '/elenco-ordini-missione');
  await page.waitForTimeout(1200);
  await page.getByTestId('anno').fill('2026');
  await page.getByTestId('filtri-avanzati').click();
  await page.getByTestId('daData').fill('2026-10-01');
  await page.getByRole('checkbox', { name: 'Richiesta Anticipo' }).check();
  await page.getByTestId('cerca').click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${DIR}/filtri-attivi-1280.png`, fullPage: true });
});
test('shot elenco vuoto', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await backendOrdine(page, ORDINE_INS, { ordini: [] });
  await loginAndOpen(page, '/elenco-ordini-missione');
  await page.waitForTimeout(1200);
  await page.getByTestId('anno').fill('2026');
  await page.getByTestId('cerca').click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${DIR}/elenco-vuoto-1280.png`, fullPage: true });
});
for (const w of [1280]) {
  test(`shot stato salvataggio ${w}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await backendOrdine(page, ORDINE_INS);
    await loginAndOpen(page, '/ordine-missione/2');
    await page.waitForTimeout(1200);
    await page.getByTestId('destinazione').fill('Torino');
    await page.locator('.ordine__piede').screenshot({ path: `${DIR}/stato-modificato-${w}.png` });
    await page.getByTestId('salva').click();
    await page.getByTestId('chiudi-notifica').click();
    await page.waitForTimeout(500);
    await page.locator('.ordine__piede').screenshot({ path: `${DIR}/stato-salvato-${w}.png` });
  });
}
test('shot indice confermato', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await backendOrdine(page, { ...ORDINE_INS, stato: 'CON', decodeStato: 'Confermato', statoFlusso: 'INS' });
  await loginAndOpen(page, '/ordine-missione/2');
  await page.waitForTimeout(1200);
  await page.getByTestId('indice-sezioni').screenshot({ path: `${DIR}/indice-confermato.png` });
});
test('shot indice firmato', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await backendOrdine(page, { ...ORDINE_INS, stato: 'DEF', decodeStato: 'Definitivo', statoFlusso: 'APP' });
  await loginAndOpen(page, '/ordine-missione/2');
  await page.waitForTimeout(1200);
  await page.getByTestId('indice-sezioni').screenshot({ path: `${DIR}/indice-firmato.png` });
});
for (const w of [1280]) {
  test(`shot indice sezioni ${w}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await backendOrdine(page, { ...ORDINE_INS, importoPresunto: null });
    await loginAndOpen(page, '/ordine-missione/2');
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${DIR}/indice-sezioni-${w}.png` });
    await page.getByTestId('indice-sezione-spese').click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${DIR}/indice-sezioni-spese-${w}.png` });
  });
}
test('shot caricamenti', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await backendOrdine(page, ORDINE_INS, { ordini: TEST_ORDINI });
  await page.route(/\/api\/rest\/ordiniMissione\/list(\?.*)?$/, async (route) => { await new Promise((r) => setTimeout(r, 4000)); return route.fallback(); });
  await loginAndOpen(page, '/elenco-ordini-missione');
  await page.waitForTimeout(1200);
  await page.getByTestId('cerca').click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${DIR}/caricamento-elenco-1280.png`, fullPage: true });
});
test('shot documento in caricamento', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await backendOrdine(page, ORDINE_INS);
  await page.route(/\/api\/rest\/ordineMissione\/getById(\?.*)?$/, async (route) => { await new Promise((r) => setTimeout(r, 4000)); return route.fallback(); });
  await loginAndOpen(page, '/ordine-missione/2');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${DIR}/caricamento-ordine-1280.png` });
});
