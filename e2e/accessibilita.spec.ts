import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';
import { loginAndOpen, mockBackend } from './mock-backend';
import { backendOrdine, ORDINE_INS } from './ordine-mock';

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});
/**
 * Accessibilita': controllo automatico axe-core (regole WCAG 2.1 A e AA: contrasti, etichette, ruoli ARIA, nomi
 * dei pulsanti, zoom...) sulle pagine principali, piu' navigazione da tastiera.
 */
async function axe(page: Page, nome: string, sel: string) {
  await page.locator(sel).first().waitFor();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(400);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const problemi = r.violations.map((v) => `${nome}: ${v.id} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`);
  expect(problemi).toEqual([]);
}
async function apri(page: Page, route: string) {
  await loginAndOpen(page, '/');
  await page.evaluate((r) => {
    const w = window as any; const inj = w.missioni; const proxy = inj.get('ProxyService');
    proxy.getTipiSpesa = () => Promise.resolve({ data: { elements: [] } });
    proxy.getTipiPasto = () => Promise.resolve({ data: { elements: [] } });
    proxy.getRimborsoKm = () => Promise.resolve({ data: { elements: [{ indennita_chilometrica: 0.35 }] } });
    inj.get('sessione').storageSet('accountWork', { ...inj.get('sessione').storageGet('account'), comuneNascita: 'ROMA' });
    location.hash = `#${r}`;
  }, route);
}
test('axe: login', async ({ page }) => { await mockBackend(page); await page.goto('/#/login'); await axe(page, 'login', 'app-login input'); });
test('axe: home', async ({ page }) => { await mockBackend(page); await loginAndOpen(page, '/'); await axe(page, 'home', 'app-home'); });
test('axe: elenco ordini', async ({ page }) => { await mockBackend(page); await loginAndOpen(page, '/elenco-ordini-missione'); await page.getByTestId('cerca').click(); await axe(page, 'elenco', 'tr.mat-mdc-row'); });
test('axe: ordine di missione', async ({ page }) => { await backendOrdine(page, ORDINE_INS); await loginAndOpen(page, '/ordine-missione/2'); await axe(page, 'ordine', 'app-ordine-missione mat-form-field'); });
test('axe: rimborso', async ({ page }) => { await backendOrdine(page, { ...ORDINE_INS, stato: 'DEF', statoFlusso: 'APP' }, { rimborso: null, anticipo: null }); await loginAndOpen(page, '/rimborso-missione'); await page.keyboard.press('Escape'); await axe(page, 'rimborso', 'app-rimborso-missione mat-form-field'); });
test('axe: dettagli spese', async ({ page }) => { await mockBackend(page); await apri(page, '/ordine-missione/ordine-missione-dettagli/2/N/2026-10-20T08:00:00/2026-10-22T19:00:00'); await axe(page, 'dettagli', 'app-ordine-dettagli h2'); });
test('axe: taxi', async ({ page }) => { await mockBackend(page); await apri(page, '/ordine-missione/taxi/2/N'); await axe(page, 'taxi', 'app-taxi-ordine mat-form-field'); });
test('axe: auto propria', async ({ page }) => { await mockBackend(page); await apri(page, '/ordine-missione/auto-propria/2/N'); await axe(page, 'auto', 'app-auto-propria-ordine mat-form-field'); });

test('tastiera: il primo Tab mostra "Salta al contenuto", Invio porta il fuoco sulla pagina', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  // pagina appena caricata: il primo Tab parte dall'inizio del documento
  await page.reload();
  await page.locator('app-elenco-ordini').waitFor();
  await page.keyboard.press('Tab');
  const salta = page.getByRole('button', { name: 'Salta al contenuto' });
  await expect(salta).toBeFocused();
  expect((await salta.boundingBox())!.y).toBeGreaterThanOrEqual(0);
  await page.keyboard.press('Enter');
  await expect(page.locator('main#contenuto')).toBeFocused();
  // il Tab successivo resta dentro la pagina, non torna al menu
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(true);
});

test('tastiera: indicatore di fuoco marcato sui pulsanti Material', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const cerca = page.getByTestId('cerca');
  await cerca.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(cerca).toBeFocused();
  const bordo = await cerca.evaluate((b) => {
    const ind = b.querySelector('.mat-focus-indicator') ?? b;
    return getComputedStyle(ind, '::before').borderTopWidth;
  });
  expect(bordo).toBe('3px');
});

test('zoom consentito e piede leggibile', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/');
  expect(await page.locator('meta[name=viewport]').getAttribute('content')).toBe('width=device-width, initial-scale=1.0');
  await expect(page.locator('.footer .text-muted')).not.toHaveCSS('color', 'rgb(153, 153, 153)');
});
