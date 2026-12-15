import { expect, Page, test } from '@playwright/test';

import { loginAndOpen, mockBackend, suggerimenti, scegli } from './mock-backend';

/** Home e pagina di login. */

function collectErrors(page: Page) {
  const errors: string[] = [];
  const ignored = [/apps\.cnr\.it/, /Failed to load resource/];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !ignored.some((re) => re.test(msg.text()))) errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

const doc = (id: number, stato: string, extra: Record<string, unknown> = {}) => ({
  id,
  anno: 2026,
  numero: id,
  dataInserimento: '2026-11-03T09:00:00',
  uid: 'mario.rossi',
  uoRich: '000.000',
  destinazione: `Destinazione ${id}`,
  oggetto: `Oggetto ${id}`,
  dataInizioMissione: '2026-11-20T08:00:00',
  dataFineMissione: '2026-11-21T19:00:00',
  decodeStatoFlusso: 'In firma',
  statoFlussoRitornoHome: stato,
  ...extra,
});

const HOME = {
  ordini: [
    doc(1, 'R', { commentFlows: 'Manca la motivazione' }),
    doc(2, 'C', { translateStatoFlusso: 'stato-flusso.INS' }),
    doc(3, 'V'),
    doc(4, 'F'),
  ],
  rimborsi: [doc(31, 'A'), doc(32, 'D')],
  annullamentiOrdini: [{ id: 71, statoFlussoRitornoHome: 'V', decodeStatoFlusso: 'Da validare', ordineMissione: doc(7, '') }],
  annullamentiRimborsi: [{ id: 81, rimborsoMissione: doc(8, '') }],
};

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

test('home: messaggio, news di versione e riquadri dei flussi con navigazione al documento', async ({ page }) => {
  const errors = collectErrors(page);
  const calls = await mockBackend(page, { home: HOME, messaggio: 'Manutenzione <b>sabato</b> dalle 8 alle 12' });
  await loginAndOpen(page, '/');

  const home = page.locator('app-home');
  await expect(home.getByTestId('home-utente')).toHaveText('Sei registrato come utente "mario.rossi".');
  await expect(home.getByTestId('home-messaggio')).toContainText('Manutenzione sabato dalle 8 alle 12');
  await expect(home.getByTestId('home-messaggio').locator('b')).toHaveText('sabato');
  await expect(home.getByTestId('home-release')).toContainText('01/12/2026');
  await expect(home.getByTestId('home-release')).toHaveAttribute('href', '#/release');
  await expect(home.getByTestId('home-attesa')).toHaveCount(0);

  // un riquadro per ogni flag della home, nell'ordine previsto
  const riquadri = home.locator('section.riquadro');
  await expect(riquadri).toHaveCount(8);
  await expect(home.getByTestId('riquadro-ordini-respinti')).toContainText('Flussi Respinti su Ordini di Missione');
  await expect(home.getByTestId('riquadro-ordini-respinti')).toContainText('Manca la motivazione');
  await expect(home.getByTestId('riquadro-rimborsi-approvati')).toContainText('Destinazione 31');
  await expect(home.getByTestId('riquadro-ordini-da-rendere-definitivi')).toContainText('Destinazione 4');
  await expect(home.getByTestId('riquadro-annullamenti-rimborsi-da-confermare')).toContainText('Destinazione 8');
  // le colonne Utente e UO sono solo per chi opera per conto della UO
  await expect(home.getByTestId('riquadro-ordini-da-validare').locator('th')).not.toContainText(['Utente']);
  // 7 documenti da gestire (gli approvati sono solo informativi)
  await expect(home.getByTestId('home-riepilogo')).toContainText('7');
  await expect(home.getByTestId('chip-rimborsi-approvati')).toContainText('1');

  // le quattro ricerche partono senza UO
  for (const re of [/annullamentoOrdineMissione\/listToValidate$/, /ordiniMissione\/listToValidate$/, /rimborsoMissione\/listToValidate$/, /annullamentoRimborsoMissione\/listToValidate$/]) {
    const url = calls.state.urls.find((u) => re.test(u.pathname));
    expect(url, re.source).toBeTruthy();
    expect(url!.searchParams.has('uoRich')).toBe(false);
  }

  // navigazione al clic sulle righe (la navigazione viene annullata e registrata,
  // per non aprire le pagine dei documenti): ogni navigazione viene sostituita subito da quella alla home
  await page.evaluate(() => {
    const w = window as any;
    w.__nav = [];
    const router = w.missioni.get('Router');
    router.events.subscribe((e: { type: number; url?: string }) => {
      // EventType.NavigationStart
      if (e.type === 0 && e.url !== '/') {
        w.__nav.push('#' + e.url);
        queueMicrotask(() => router.navigateByUrl('/', { replaceUrl: true }));
      }
    });
  });
  await home.getByTestId('riquadro-ordini-da-validare').getByText('Destinazione 3').click();
  await home.getByTestId('riquadro-ordini-da-rendere-definitivi').getByText('Destinazione 4').click();
  await home.getByTestId('riquadro-annullamenti-da-validare').getByText('Destinazione 7').click();
  await home.getByTestId('riquadro-rimborsi-da-approvare').locator('tr.riquadro__riga').first().press('Enter');
  await expect
    .poll(() => page.evaluate(() => (window as any).__nav))
    .toEqual(['#/ordine-missione/3/S', '#/ordine-missione/4/D', '#/annullamento-ordine-missione/71/S', '#/rimborso-missione/32']);
  expect(errors).toEqual([]);
});

test('home: senza flussi mostra "Nessun documento in lavorazione per questa Unità Organizzativa"', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page);
  await loginAndOpen(page, '/');
  const home = page.locator('app-home');
  await expect(home.getByTestId('home-regolari')).toContainText('Nessun documento in lavorazione per questa Unità Organizzativa');
  await expect(home.locator('section.riquadro')).toHaveCount(0);
  await expect(home.getByTestId('home-messaggio')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('home: l\'utente che opera per altre UO sceglie la UO e vede utente e UO dei documenti', async ({ page }) => {
  const errors = collectErrors(page);
  const calls = await mockBackend(page, { home: { ordini: [doc(3, 'V', { uid: 'anna.bianchi', uoRich: '000.002' })] } });
  await loginAndOpen(page, '/');
  await page.evaluate(() => {
    const injector = (window as any).missioni;
    const proxy = injector.get('ProxyService');
    proxy.getUos = () => Promise.resolve({ data: { elements: [
      { cd_unita_organizzativa: '000.001', ds_unita_organizzativa: 'Ufficio uno' },
      { cd_unita_organizzativa: '000.002', ds_unita_organizzativa: 'Ufficio due' },
      { cd_unita_organizzativa: '000.003', ds_unita_organizzativa: 'Non abilitata' },
    ] } });
    const session = injector.get('Session');
    const uos = [{ codice_uo: '000001' }, { codice_uo: '000002' }];
    const create = session.create;
    session.create = function (...args: unknown[]) {
      create.apply(this, args);
      this.uoForUsersSpecial = uos;
    };
    const storage = injector.get('sessione');
    storage.storageSet('account', { ...storage.storageGet('account'), codice_uo: '000001', uoForUsersSpecial: uos });
    location.hash = '#/elenco-ordini-missione';
  });
  await expect(page.locator('app-elenco-ordini')).toHaveCount(1);
  calls.state.urls.length = 0;
  await page.evaluate(() => (location.hash = '#/'));

  const home = page.locator('app-home');
  // piu' UO abilitate: prima ricerca senza UO
  await expect(home.getByTestId('riquadro-ordini-da-validare')).toBeVisible();
  await expect(home.getByTestId('riquadro-ordini-da-validare').locator('th')).toContainText(['Utente']);
  await expect(home.getByTestId('riquadro-ordini-da-validare')).toContainText('anna.bianchi');

  await expect(home.getByTestId('home-uo').locator('option:not([disabled])')).toHaveCount(2);
  await scegli(home.getByTestId('home-uo'), /Ufficio due/);
  await expect
    .poll(() => calls.state.urls.filter((u) => u.pathname.endsWith('/listToValidate') && u.searchParams.get('uoRich') === '000.002').length)
    .toBe(4);
  expect(errors).toEqual([]);
});

test('login ridisegnato: il pulsante si abilita con utente e password', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/#/');
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('#/login');
  const pulsante = page.locator('.login button[type="submit"]');
  await expect(page.locator('.login__titolo')).toBeVisible();
  await expect(pulsante).toBeDisabled();
  await page.locator('#username').fill('mario.rossi');
  await expect(pulsante).toBeDisabled();
  await page.locator('#password').fill('password');
  await expect(pulsante).toBeEnabled();
  await pulsante.click();
  await expect(page.locator('app-home')).toHaveCount(1);
});

test('home: i riquadri compaiono tutti insieme, con la barra di avanzamento durante la ricerca', async ({ page }) => {
  // data di inserimento come la manda il server ("gg/mm/aaaa"), con giorno > 12
  const dati = { ...HOME, ordini: [doc(2, 'C', { dataInserimento: '28/11/2026' }), doc(5, 'C', { dataInserimento: '03/12/2026' }), ...HOME.ordini.slice(2)] };
  await mockBackend(page, { home: dati });
  // un elenco lento: finche' non arriva nessun riquadro e' mostrato, solo la barra con l'avanzamento
  await page.route(/rimborsoMissione\/listToValidate$/, async (route) => {
    if (route.request().url().includes('annullamento')) return route.fallback();
    await new Promise((r) => setTimeout(r, 1500));
    await route.fallback();
  });
  await loginAndOpen(page, '/');
  const home = page.locator('app-home');
  await expect(home.getByTestId('home-attesa')).toBeVisible();
  await expect(home.locator('app-barra-avanzamento')).toHaveAttribute('data-modo', 'determinate');
  await expect(home.locator('[data-testid^="riquadro-"]')).toHaveCount(0);
  await expect(home.getByTestId('home-attesa')).toHaveCount(0);
  await expect(home.locator('[data-testid^="riquadro-"]').first()).toBeVisible();
  await expect(home.locator('td.col-data', { hasText: '28/11/2026' })).toHaveCount(1);
  await expect(home.locator('td.col-data', { hasText: '03/12/2026' })).toHaveCount(1);
});
