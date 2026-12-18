import { expect, Page, Request, test } from '@playwright/test';
import ExcelJS from 'exceljs';
import { readFile } from 'node:fs/promises';

import { loginAndOpen, mockBackend } from './mock-backend';

/** Librerie esterne: ExcelJS a richiesta, marked per le note di rilascio, swagger-ui 5, plugin Bootstrap per il menu SSO. */

function collectErrors(page: Page) {
  const errors: string[] = [];
  const ignored = [/apps\.cnr\.it/, /Failed to load resource/];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !ignored.some((re) => re.test(msg.text()))) errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

test('ExcelJS non si scarica all\'avvio: arriva in anticipo dopo la prima ricerca e produce il foglio con titolo e intestazioni', async ({ page }) => {
  const errors = collectErrors(page);
  const grandi: string[] = [];
  page.on('response', async (r) => {
    if (/\/chunk-[\w-]+\.js$/.test(r.url())) {
      const body = await r.body().catch(() => Buffer.alloc(0));
      if (body.length > 500_000) grandi.push(r.url());
    }
  });
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  await page.waitForLoadState('networkidle');
  expect(grandi).toEqual([]); // niente ExcelJS all'avvio, neanche col precaricamento delle pagine
  expect(await page.evaluate(() => typeof (window as unknown as { ExcelJS?: unknown }).ExcelJS)).toBe('undefined');

  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('cerca').click();
  // appena compaiono i risultati ExcelJS si scarica quando il browser e' libero, prima del clic su "Esporta Excel"
  await expect.poll(() => grandi.length, { timeout: 10000 }).toBe(1);
  const download = page.waitForEvent('download');
  await elenco.getByTestId('excel').click();
  const file = await (await download).path();
  expect(grandi).toHaveLength(1); // l'export non lo riscarica
  expect(grandi[0]).toMatch(/\/chunk-[\w-]+\.js$/);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await readFile(file)) as unknown as ArrayBuffer);
  const foglio = wb.worksheets[0];
  expect(String(foglio.getCell('A1').value)).toMatch(/ordini/i);
  expect(foglio.rowCount).toBeGreaterThan(3);
  expect(errors).toEqual([]);
});

test('Excel dei rimborsi: colonne comuni agli elenchi, poi date e ordine del rimborso', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-rimborsi-missione');
  const elenco = page.locator('app-elenco-rimborsi');
  await elenco.getByTestId('cerca').click();
  await expect(elenco.locator('tbody tr').first()).toBeVisible();
  const download = page.waitForEvent('download');
  await elenco.getByTestId('excel').click();
  const scaricato = await download;
  expect(scaricato.suggestedFilename()).toMatch(/^ElencoRimborsiMissione_\d{8}\.xlsx$/);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await readFile(await scaricato.path())) as unknown as ArrayBuffer);
  const foglio = wb.worksheets[0];
  expect(String(foglio.getCell('A1').value)).toBe('Elenco Rimborsi di Missione');
  // testo delle celle, con gli a capo delle intestazioni lunghe tolti
  const righe: string[][] = [];
  foglio.eachRow((r) => righe.push((r.values as unknown[]).slice(1).map((v) => String(v ?? '').replace(/\s+/g, ' '))));
  expect(righe[2]).toEqual(['Anno', 'Numero', 'Stato', 'Destinazione', 'Oggetto', 'Data Inizio', 'Data Fine', 'Anno Ordine', 'Numero Ordine']);
  expect(righe[3].slice(0, 5)).toEqual(['2026', '4', 'Inserito', 'Bruxelles', 'Riunione progetto europeo']);
  expect(errors).toEqual([]);
});

test('note di rilascio con marked: titoli, grassetto ed elenchi, senza librerie globali', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page);
  await loginAndOpen(page, '/release');
  const release = page.locator('app-release-notes');
  await expect(release.getByRole('heading', { name: 'VERSIONE 5.0.6 del 01/12/2026' })).toBeVisible();
  await expect(release.locator('strong', { hasText: 'Manuali' })).toBeVisible();
  await expect(release.locator('li').first()).toBeVisible();
  expect(await page.evaluate(() => typeof (window as unknown as { markdown?: unknown }).markdown)).toBe('undefined');
  expect(errors).toEqual([]);
});

test('senza Keycloak non si scarica nulla del menu SSO del CNR: niente jQuery, Bootstrap, sso-cnr.* o apps.cnr.it', async ({ page }) => {
  const richieste: string[] = [];
  page.on('request', (r) => richieste.push(r.url()));
  await mockBackend(page);
  await loginAndOpen(page, '/');
  await expect(page.locator('app-home')).toHaveCount(1);
  expect(await page.evaluate(() => typeof (window as unknown as { jQuery?: unknown }).jQuery)).toBe('undefined');
  expect(richieste.filter((u) => /sso-cnr\.(js|css)|apps\.cnr\.it|vendor\.js/.test(u))).toEqual([]);
  // gli stili delle glyphicon e dei popover non sono nello stile dell'applicazione
  const regoleSso = await page.evaluate(() =>
    Array.from(document.styleSheets).flatMap((f) => Array.from(f.cssRules)).filter((r) => /\.(glyphicon|popover)\b/.test(r.cssText)).length,
  );
  expect(regoleSso).toBe(0);
});

const OPENAPI_3 = {
  openapi: '3.0.1',
  info: { title: 'Missioni API', version: '1.0' },
  paths: { '/api/rest/ordiniMissione/list': { get: { tags: ['ordini'], summary: 'Elenco ordini', responses: { 200: { description: 'OK' } } } } },
};

async function apriSwagger(page: Page, v3: boolean) {
  const richieste: Request[] = [];
  await page.route('**/v3/api-docs', (route) => {
    richieste.push(route.request());
    return v3 ? route.fulfill({ json: OPENAPI_3 }) : route.fulfill({ status: 404, body: '' });
  });
  await page.route('**/v2/api-docs', (route) => {
    richieste.push(route.request());
    return route.fulfill({ json: { swagger: '2.0', info: { title: 'Missioni API v2', version: '1.0' }, paths: {} } });
  });
  await page.goto('/swagger-ui/index.html');
  return richieste;
}

test('swagger-ui 5: legge /v3/api-docs con il cookie del login, senza token in JavaScript', async ({ page }) => {
  const errors = collectErrors(page);
  const richieste = await apriSwagger(page, true);
  await expect(page.getByRole('heading', { name: /Missioni API/ })).toBeVisible();
  // operazioni chiuse all'apertura (docExpansion 'none'): si apre il gruppo
  await page.getByRole('button', { name: 'Expand operation' }).click();
  await expect(page.getByText('Elenco ordini')).toBeVisible();
  // il token arriva al backend nel cookie HttpOnly; la pagina aggiunge solo l'intestazione dell'applicazione
  expect(richieste[0].headers()['authorization']).toBeUndefined();
  expect(richieste[0].headers()['x-requested-with']).toBe('XMLHttpRequest');
  expect(errors).toEqual([]);
});

test('swagger-ui 5: senza /v3/api-docs mostra un avviso chiaro e non chiama piu\' /v2/api-docs (springfox)', async ({ page }) => {
  const richieste = await apriSwagger(page, false);
  await expect(page.locator('#swagger-ui.avviso')).toContainText('/v3/api-docs ha risposto 404');
  expect(richieste.map((r) => new URL(r.url()).pathname)).not.toContain('/v2/api-docs');
});
