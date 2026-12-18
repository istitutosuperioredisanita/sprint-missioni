import { expect, Page, test } from '@playwright/test';

import { chiudiNotifica, loginAndOpen, mockBackend } from './mock-backend';
import { backendOrdine, ORDINE_INS } from './ordine-mock';

/** Scorciatoie da tastiera (Ctrl+S, "/") e stampa della pagina dell'ordine. */

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

const modal = (page: Page) => page.locator('cdk-dialog-container').last();

test('Ctrl+S salva l\'ordine anche dal campo che si sta scrivendo; con una finestra aperta non fa nulla', async ({ page }) => {
  const { ctx } = await backendOrdine(page, ORDINE_INS);
  await loginAndOpen(page, '/ordine-missione/2');
  await expect(page.getByTestId('salva')).toHaveAttribute('aria-keyshortcuts', 'Control+S');
  const destinazione = page.getByTestId('destinazione');
  await destinazione.fill('Torino');
  await destinazione.press('Control+s');
  await chiudiNotifica(page, 'Ordine Missione modificata in bozza con successo');
  const put = ctx.ordini.filter((o) => o.method === 'PUT');
  expect(put).toHaveLength(1);
  expect((put[0].body as { destinazione: string }).destinazione).toBe('Torino');

  // con la finestra "Esci senza salvare" aperta la pagina sotto non si salva
  await destinazione.fill('Bari');
  await page.locator('app-ordine-missione').getByTestId('chiudi').click();
  await expect(modal(page)).toContainText('Hai fatto delle modifiche');
  await page.keyboard.press('Control+s');
  await modal(page).getByRole('button', { name: 'Resta sulla pagina' }).click();
  expect(ctx.ordini.filter((o) => o.method === 'PUT')).toHaveLength(1);
});

test('Ctrl+S nelle pagine senza salvataggio non apre il "Salva con nome" del browser', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const bloccato = await page.evaluate(() => {
    const e = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true });
    document.body.dispatchEvent(e);
    return e.defaultPrevented;
  });
  expect(bloccato).toBe(true);
});

test('"/" porta il fuoco sulla ricerca (elenchi e FAQ), ma dentro un campo si scrive', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('cerca').focus();
  await page.keyboard.press('/');
  await expect(elenco.getByTestId('anno')).toBeFocused();

  await page.locator('app-menu a[href="#/faq"]').click();
  const cerca = page.getByTestId('faq-cerca');
  await expect(cerca).toHaveAttribute('aria-keyshortcuts', '/');
  await page.locator('#contenuto').focus();
  await page.keyboard.press('/');
  await expect(cerca).toBeFocused();
  await page.keyboard.type('auto/taxi');
  await expect(cerca).toHaveValue('auto/taxi');
});

test('stampa dell\'ordine: solo i dati su A4 verticale, senza indice, barra dei pulsanti, ricerca e azioni', async ({ page }) => {
  await backendOrdine(page, { ...ORDINE_INS, note: 'Prima riga\nSeconda riga\nTerza riga\nQuarta riga\nQuinta riga' });
  await loginAndOpen(page, '/ordine-missione/2');
  await page.getByTestId('destinazione').waitFor();
  await page.emulateMedia({ media: 'print' });
  const ordine = page.locator('app-ordine-missione');
  await expect(ordine.locator('app-indice-sezioni')).toBeHidden();
  await expect(ordine.locator('.ordine__piede')).toBeHidden();
  await expect(ordine.getByTestId('dettagli-spesa')).toBeHidden();
  await expect(ordine.getByTestId('cronologia')).toBeHidden();
  // le richieste aggiuntive restano: dicono Si/No
  await expect(ordine.getByTestId('taxi')).toBeVisible();
  await expect(ordine.getByTestId('destinazione')).toBeVisible();
  const note = ordine.getByTestId('note');
  await expect(note).toHaveCSS('resize', 'none');
  // le note si stampano intere: il campo e' alto quanto il testo
  expect(await note.evaluate((t) => t.scrollHeight <= t.clientHeight + 1)).toBe(true);
  expect(await ordine.locator('xpath=ancestor::main').evaluate((m) => getComputedStyle(m).getPropertyValue('page'))).toBe('documento');
  // sullo schermo tutto torna com'era
  await page.emulateMedia({ media: 'screen' });
  await expect(ordine.locator('app-indice-sezioni')).toBeVisible();
  await expect(ordine.locator('.ordine__piede')).toBeVisible();
});
