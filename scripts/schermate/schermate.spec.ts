import { test } from '@playwright/test';
import { loginAndOpen, mockBackend, TEST_ORDINI, TEST_RIMBORSI } from '../../e2e/mock-backend';
import { backendOrdine, ORDINE_INS } from '../../e2e/ordine-mock';

/**
 * Schermate delle pagine principali (desktop 1280 e telefono 390) per confrontare l'interfaccia prima/dopo.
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
];
for (const w of [1280, 390]) {
  for (const [nome, rotta] of pagine) {
    test(`shot ${nome} ${w}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 900 });
      await backendOrdine(page, ORDINE_INS, {
        ordini: TEST_ORDINI, rimborsi: TEST_RIMBORSI,
        home: { ordini: TEST_ORDINI, rimborsi: TEST_RIMBORSI },
        messaggio: 'Manutenzione programmata venerdi sera.',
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
