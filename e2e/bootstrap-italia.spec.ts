import { expect, test } from '@playwright/test';

import { loginAndOpen } from './mock-backend';
import { backendOrdine, ORDINE_INS } from './ordine-mock';

/** Componenti di Bootstrap Italia nella struttura della pagina: briciole di pane, piede, "torna su", callout. */

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

test('briciole di pane: Home / elenco / documento / pagina, con la pagina corrente segnata', async ({ page }) => {
  await backendOrdine(page, ORDINE_INS);
  await loginAndOpen(page, '/');
  const briciole = page.getByTestId('briciole');
  // in home non ci sono
  await expect(page.locator('app-home')).toBeVisible();
  await expect(briciole).toHaveCount(0);

  await page.evaluate(() => (location.hash = '#/ordine-missione/2'));
  await expect(briciole.locator('li')).toHaveText(['Home/', 'Elenco Ordini di Missione/', 'Ordine di missione']);
  await expect(briciole.locator('[aria-current="page"]')).toHaveText('Ordine di missione');
  await expect(briciole).toHaveAttribute('aria-label', 'Percorso di navigazione');

  await page.getByTestId('taxi').click();
  await expect(briciole.locator('a')).toHaveText(['Home', 'Elenco Ordini di Missione', 'Ordine di missione']);
  await expect(briciole.locator('a').nth(2)).toHaveAttribute('href', '#/ordine-missione/2');
  await briciole.getByRole('link', { name: 'Elenco Ordini di Missione' }).click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/elenco-ordini-missione');
  await expect(briciole.locator('li')).toHaveText(['Home/', 'Elenco ordini di missione']);
});

test('piede con i collegamenti, "torna su" dopo lo scorrimento, avviso della home come callout', async ({ page }) => {
  await backendOrdine(page, ORDINE_INS, { messaggio: 'Manutenzione sabato' });
  await loginAndOpen(page, '/');
  const avviso = page.getByTestId('home-messaggio');
  await expect(avviso).toHaveClass(/callout note/);
  await expect(avviso.locator('.callout-title')).toHaveText('Avviso');

  const piede = page.getByTestId('piede-collegamenti');
  await expect(piede.getByRole('heading')).toHaveText(['Missioni', 'Supporto']);
  await expect(piede.getByRole('link', { name: 'Note di rilascio' })).toHaveAttribute('href', '#/release');

  await page.evaluate(() => (location.hash = '#/ordine-missione/2'));
  await expect(page.getByTestId('destinazione')).toHaveValue('Milano');
  const torna = page.getByTestId('torna-su');
  await expect(torna).not.toHaveClass(/back-to-top-show/);
  await page.evaluate(() => window.scrollTo(0, 1500));
  await expect(torna).toHaveClass(/back-to-top-show/);
  await torna.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator('#contenuto')).toBeFocused();
});
