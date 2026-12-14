import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';
import { loginAndOpen, mockBackend } from './mock-backend';
import { backendOrdine, ORDINE_INS } from './ordine-mock';

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});
/**
 * Accessibilita': controllo automatico axe-core (regole WCAG 2.1 A e AA: contrasti, etichette, ruoli ARIA, nomi
 * dei pulsanti, zoom...) su tutte le pagine utente, piu' navigazione da tastiera.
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

// altre pagine: elenchi, anagrafiche, account, FAQ, manuali, note di rilascio, richieste dell'ordine
test('axe: elenco rimborsi', async ({ page }) => { await mockBackend(page); await loginAndOpen(page, '/elenco-rimborsi-missione'); await axe(page, 'elenco rimborsi', 'app-elenco-rimborsi'); });
test('axe: ordini da rendere definitivi', async ({ page }) => { await mockBackend(page); await loginAndOpen(page, '/ordini-missione-da-rendere-definitivi'); await axe(page, 'da rendere definitivi', 'app-ordini-da-rendere-definitivi'); });
test('axe: faq', async ({ page }) => { await mockBackend(page); await loginAndOpen(page, '/faq'); await axe(page, 'faq', 'app-faq input'); });
test('axe: manuali', async ({ page }) => { await mockBackend(page); await loginAndOpen(page, '/manual'); await axe(page, 'manuali', 'app-manual'); });
test('axe: note di rilascio', async ({ page }) => { await mockBackend(page); await loginAndOpen(page, '/release'); await axe(page, 'note di rilascio', 'app-release-notes'); });
test('axe: auto propria (anagrafica)', async ({ page }) => { await mockBackend(page); await loginAndOpen(page, '/autoPropria'); await axe(page, 'anagrafica auto', 'app-auto-propria'); });
test('axe: dati patente', async ({ page }) => { await mockBackend(page); await loginAndOpen(page, '/datiPatente'); await axe(page, 'patente', 'app-dati-patente'); });
test('axe: impostazioni account', async ({ page }) => { await mockBackend(page); await loginAndOpen(page, '/settings'); await axe(page, 'impostazioni', 'app-settings input'); });
test('axe: annullamento ordine', async ({ page }) => { await mockBackend(page); await loginAndOpen(page, '/annullamento-ordine-missione'); await axe(page, 'annullamento ordine', 'app-annullamento-ordine'); });
test('axe: richiesta anticipo', async ({ page }) => { await mockBackend(page); await apri(page, '/ordine-missione/richiesta-anticipo/2/N'); await axe(page, 'anticipo', 'app-richiesta-anticipo'); });
test('axe: auto a noleggio', async ({ page }) => { await mockBackend(page); await apri(page, '/ordine-missione/autoNoleggio/2/N'); await axe(page, 'noleggio', 'app-auto-noleggio-ordine mat-form-field'); });
test('axe: pagina di errore', async ({ page }) => { await mockBackend(page); await loginAndOpen(page, '/error'); await axe(page, 'errore', 'app-error-page'); });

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

test('tastiera: indicatore di fuoco di Bootstrap Italia sui pulsanti, solo da tastiera', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const cerca = page.getByTestId('cerca');
  await cerca.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(cerca).toBeFocused();
  // anello bianco (2px) e nero (5px) di Bootstrap Italia
  await expect(cerca).toHaveCSS('box-shadow', 'rgb(255, 255, 255) 0px 0px 0px 2px, rgb(0, 0, 0) 0px 0px 0px 5px');
  // con il mouse l'anello non c'e'
  await page.mouse.click(5, 5);
  await cerca.click();
  await expect(cerca).toBeFocused();
  await expect(cerca).toHaveCSS('box-shadow', 'none');
});

test('zoom consentito e piede leggibile', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/');
  expect(await page.locator('meta[name=viewport]').getAttribute('content')).toBe('width=device-width, initial-scale=1.0');
  // piede di Bootstrap Italia: testo bianco su blu scuro
  await expect(page.locator('footer.it-footer .it-footer-small-prints-list')).toHaveCSS('color', 'rgb(255, 255, 255)');
});
