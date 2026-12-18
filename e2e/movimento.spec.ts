import { expect, Page, test } from '@playwright/test';

import { loginAndOpen, mockBackend, TEST_ORDINI } from './mock-backend';

/**
 * Movimento dell'interfaccia (blocco 8): transizioni tra le pagine (View Transitions del router), animazioni di
 * comparsa e scomparsa (animate.enter / animate.leave) e posizione dell'elenco ritrovata tornando con "Chiudi".
 * Gli altri test girano con il movimento ridotto (playwright.config.ts); qui le animazioni sono attive.
 */
test.use({ reducedMotion: 'no-preference' });

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

const molti = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ ...TEST_ORDINI[0], id: 1000 + i, numero: i + 1, destinazione: `Citta ${i + 1}` }));

/** Conta le View Transitions avviate e quelle saltate. */
async function spiaTransizioni(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { transizioni: { avviate: number; saltate: number } };
    w.transizioni = { avviate: 0, saltate: 0 };
    const originale = document.startViewTransition?.bind(document);
    if (!originale) return;
    document.startViewTransition = ((arg: ViewTransitionUpdateCallback) => {
      w.transizioni.avviate++;
      const t = originale(arg);
      const salta = t.skipTransition.bind(t);
      t.skipTransition = () => {
        w.transizioni.saltate++;
        salta();
      };
      return t;
    }) as typeof document.startViewTransition;
  });
  return () => page.evaluate(() => (window as unknown as { transizioni: { avviate: number; saltate: number } }).transizioni);
}

/** Animazioni lunghe 2 secondi: cosi' le classi di animate.enter/leave si vedono con calma. */
async function rallenta(page: Page) {
  await page.addStyleTag({ content: ':root { --movimento-breve: 2s; --movimento-medio: 2s; }' });
}

test('cambio di pagina con una View Transition; con il movimento ridotto la transizione si salta', async ({ page }) => {
  const transizioni = await spiaTransizioni(page);
  await mockBackend(page);
  await loginAndOpen(page, '/');
  const prima = (await transizioni()).avviate;
  await page.locator('app-menu a[href="#/faq"]').first().click();
  await expect(page.locator('app-faq')).toHaveCount(1);
  await expect.poll(async () => (await transizioni()).avviate).toBeGreaterThan(prima);
  expect((await transizioni()).saltate).toBe(0);
  // menu e piede hanno un nome proprio: restano fermi mentre cambia il contenuto
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('app-menu')!).viewTransitionName)).toBe('menu');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => (location.hash = '#/release'));
  await expect(page.locator('app-release-notes')).toHaveCount(1);
  await expect.poll(async () => (await transizioni()).saltate).toBeGreaterThan(0);
});

test('chip dei filtri, tabella e filtri avanzati compaiono e spariscono con un\'animazione', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  await rallenta(page);
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('anno').fill('2025');
  await elenco.getByTestId('cerca').click();
  const chip = elenco.locator('.filtri-attivi__chip[data-filtro="anno"]');
  await expect(chip).toHaveClass(/entra-scala/);
  await expect(elenco.locator('app-tabella-missioni')).toHaveClass(/entra-dissolvenza/);
  // a fine animazione Angular toglie la classe
  await expect(chip).not.toHaveClass(/entra-scala/, { timeout: 5000 });

  // la X: il chip resta il tempo dell'animazione di uscita, poi sparisce
  await chip.getByRole('button').click();
  await expect(chip).toHaveClass(/esce-scala/);
  await expect(chip).toHaveCount(0, { timeout: 5000 });

  // filtri avanzati: aprendoli parte l'animazione di apertura
  await elenco.getByTestId('filtri-avanzati').click();
  const avanzati = elenco.locator('.filtri__avanzati');
  await expect(avanzati).toBeVisible();
  await expect
    .poll(() => avanzati.evaluate((el) => el.getAnimations().some((a) => (a as CSSAnimation).animationName.endsWith('filtri-apri'))))
    .toBe(true);
});

test('tornando con "Chiudi" l\'elenco ritrova la posizione e la riga del documento aperto si evidenzia', async ({ page }) => {
  await mockBackend(page, { ordini: molti(40) });
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('cerca').click();
  await elenco.locator('select.tabella__select').selectOption('50');
  await expect(elenco.locator('tr.tabella__riga')).toHaveCount(40);

  const riga = elenco.locator('tr.tabella__riga').nth(30);
  await riga.scrollIntoViewIfNeeded();
  const posizione = await page.evaluate(() => Math.round(window.scrollY));
  expect(posizione).toBeGreaterThan(300);
  await riga.locator('td').nth(1).click();
  await expect(page.locator('app-ordine-missione')).toHaveCount(1);
  // la nuova pagina parte dall'inizio
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

  await page.locator('app-ordine-missione').getByTestId('chiudi').click();
  await expect(elenco.locator('tr.tabella__riga')).toHaveCount(40);
  await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(posizione);
  await expect(elenco.locator('tr.tabella__riga--recente')).toHaveCount(1);
  await expect(elenco.locator('tr.tabella__riga--recente')).toContainText('Citta 31');
});

test('notifica di esito e finestre di dialogo entrano con un\'animazione', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/');
  await rallenta(page);
  await page.evaluate(() => (window as any).missioni.get('ui').ok('Salvato'));
  await expect(page.getByTestId('notifica')).toHaveClass(/notifica--entra/);
  await page.evaluate(() => (window as any).missioni.get('ui').confirm('Sicuro?', () => undefined));
  const pannello = page.locator('.finestra-pannello .cdk-dialog-container');
  await expect(pannello).toBeVisible();
  const nomi = await pannello.evaluate((el) => el.getAnimations().map((a) => (a as CSSAnimation).animationName));
  expect(nomi).toContain('movimento-scala-entra');
});
