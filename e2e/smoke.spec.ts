import { expect, test } from '@playwright/test';

import { COOKIE_TOKEN, loginAndOpen, mockBackend, TEST_FAQ, TEST_TOKEN } from './mock-backend';

/** Errori in console e nella pagina, esclusi quelli dovuti all'ambiente di test. */
function collectErrors(page: import('@playwright/test').Page) {
  const errors: string[] = [];
  const ignored = [/apps\.cnr\.it/, /Failed to load resource/];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !ignored.some((re) => re.test(msg.text()))) errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

test.beforeEach(async ({ page }) => {
  // Script SSO esterno del CNR: non raggiungibile nei test.
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

test('avvio: applicazione Angular, login e home', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page);
  await loginAndOpen(page, '/');

  // applicazione Angular con i suoi servizi
  expect(await page.evaluate(() => ({ angular: typeof (window as any).angular, servizi: typeof (window as any).missioni?.get }))).toEqual({
    angular: 'undefined',
    servizi: 'function',
  });
  await expect(page.locator('app-root app-home')).toHaveCount(1);
  // l'utente di prova risulta autenticato e il menu e' visibile
  await expect(page.locator('a[href="#/faq"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('le URL restano nel formato #/percorso (hashPrefix vuoto)', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/manual');
  await page.locator('a[href="#/faq"]').click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/faq');
});

test('FAQ: pagina Angular Material dentro ngRoute', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page);
  await loginAndOpen(page, '/faq');

  const faq = page.locator('app-faq');
  await expect(faq.getByRole('heading', { name: 'FAQ' })).toBeVisible();
  await expect(faq.locator('mat-expansion-panel')).toHaveCount(TEST_FAQ.length);
  await faq.getByText(TEST_FAQ[0].anomalia).click();
  await expect(faq.getByText(TEST_FAQ[0].risposta)).toBeVisible();
  expect(errors).toEqual([]);
});

test('le chiamate HttpClient portano il cookie HttpOnly del login e X-Requested-With, mai Authorization', async ({ page }) => {
  const calls = await mockBackend(page);
  const faqRequests: Record<string, string>[] = [];
  page.on('request', async (req) => {
    if (req.url().includes('api/rest/config/faq')) faqRequests.push(await req.allHeaders());
  });
  await loginAndOpen(page, '/faq');
  // La prima richiesta parte prima del login; quella dopo il login porta il cookie, che il browser aggiunge da solo.
  await expect.poll(() => faqRequests.at(-1)?.['cookie'] ?? '').toContain(`${COOKIE_TOKEN}=${TEST_TOKEN}`);
  expect(faqRequests.at(-1)?.['authorization']).toBeUndefined();
  expect(faqRequests.at(-1)?.['x-requested-with']).toBe('XMLHttpRequest');
  // nessuna chiamata che modifica dati e' partita senza l'intestazione che il backend chiede con il cookie
  expect(calls.state.senzaIntestazione).toEqual([]);
});

test('utente non autenticato: redirect al login', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/#/elenco-ordini-missione');
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('#/login');
});

// Le pagine principali si riaprono senza errori dopo il login.
const legacyRoutes = [
  '/', '/rimborso-missione',
];
for (const route of legacyRoutes) {
  test(`pagina #${route} si apre senza errori`, async ({ page }) => {
    const errors = collectErrors(page);
    await mockBackend(page);
    await loginAndOpen(page, route);
    // Prima del login il controller della pagina protetta parte comunque e puo' leggere
    // un account vuoto: contano solo gli errori dopo il login.
    errors.length = 0;
    await page.evaluate(() => (location.hash = '#/faq'));
    await expect(page.locator('app-faq')).toHaveCount(1);
    await page.evaluate((r) => (location.hash = `#${r}`), route);
    await expect(page.locator('.vista > :not(router-outlet)')).toHaveCount(1);
    await page.waitForLoadState('networkidle');
    expect(errors).toEqual([]);
  });
}

test('ordine di missione: senza afferenza valida torna alla home con il messaggio', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page);
  // l'utente di prova non ha afferenza: la pagina lo riporta alla home
  await loginAndOpen(page, '/ordine-missione', '/');
  errors.length = 0; // contano gli errori dopo il login
  await expect(page.getByText(/nessuna afferenza valida/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('tema ISS: barra blu, banner solo in home, sezioni arrotondate', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/');
  const navbar = page.locator('app-menu nav.menu');
  await expect(navbar).toHaveCSS('background-color', 'rgb(1, 44, 84)');
  await expect(page.locator('.iss-banner')).toBeVisible();

  await page.evaluate(() => (location.hash = '#/rimborso-missione'));
  await expect(page.locator('.iss-banner')).toBeHidden();
  // il rimborso ha le sezioni arrotondate come le altre pagine
  await expect(page.locator('.vista .sezione:visible').first()).toHaveCSS('border-radius', '12px');
});

test('nessuno script o libreria non usati viene caricato', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page);
  await loginAndOpen(page, '/');
  const stato = await page.evaluate(() => {
    const w = window as any;
    return {
      angular: typeof w.angular,
      script: Array.from(document.querySelectorAll('script[src]')).map((s) => (s as HTMLScriptElement).getAttribute('src')).filter((src) => /missioni-legacy|angular/.test(src ?? '')),
      attributi: document.querySelectorAll('[ng-view], [ng-controller], [ng-app], [ng-show]').length,
      moment: typeof w.moment,
      lodash: typeof w._,
      selectize: typeof w.jQuery?.fn?.selectize,
      datepicker: typeof w.jQuery?.fn?.datepicker,
      fileupload: typeof w.jQuery?.fn?.fileupload,
      fogli: Array.from(document.querySelectorAll('link[rel=stylesheet]')).map((l) => (l as HTMLLinkElement).getAttribute('href')),
    };
  });
  expect(stato).toEqual({
    angular: 'undefined',
    script: [],
    attributi: 0,
    moment: 'undefined',
    lodash: 'undefined',
    selectize: 'undefined',
    datepicker: 'undefined',
    fileupload: 'undefined',
    // un solo foglio di stile, quello della build
    fogli: [expect.stringMatching(/^styles-[A-Z0-9]+\.css$/)],
  });
  // le note di rilascio si aprono senza librerie globali (marked e' nel loro chunk)
  await page.evaluate(() => (location.hash = '#/release'));
  await expect(page.locator('app-release-notes')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('icone Material dal font incluso nella build (niente glyphicon o Font Awesome nei componenti)', async ({ page }) => {
  const errors = collectErrors(page);
  const font: string[] = [];
  page.on('request', (r) => {
    if (/\.(woff2?|ttf|eot)(\?|$)/.test(r.url())) font.push(new URL(r.url()).pathname);
  });
  await mockBackend(page);
  await loginAndOpen(page, '/');
  const icona = page.locator('app-menu mat-icon', { hasText: 'home' }).first();
  await expect(icona).toHaveCSS('font-family', /Material Icons Outlined/);
  await expect.poll(() => page.evaluate(() => document.fonts.check('24px "Material Icons Outlined"', 'home'))).toBe(true);
  await page.locator('app-menu').getByTestId('menu-anagrafiche').click();
  await expect(page.locator('.mat-mdc-menu-panel mat-icon', { hasText: 'directions_car' })).toBeVisible();
  // nessun componente usa piu' glyphicon o Font Awesome; il font delle icone e' locale, senza CDN
  expect(await page.locator('.glyphicon, .fa').count()).toBe(0);
  expect(font.length).toBeGreaterThan(0);
  expect(font.every((f) => /material-icons-outlined-[A-Z0-9]+\.woff2$/.test(f)), font.join()).toBe(true);
  for (const url of ['styles/bootstrap.css', 'styles/font-awesome.css', 'styles/missioni.css', 'fonts/fontawesome-webfont.woff']) {
    expect((await page.request.get(url)).status(), url).toBe(404);
  }
  expect(errors).toEqual([]);
});

test('pagina senza residui: lingua it, solo traduzioni it/en, sessione dai servizi Angular', async ({ page }) => {
  const errors = collectErrors(page);
  const traduzioni: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/i18n/')) traduzioni.push(new URL(r.url()).pathname.split('/').pop() ?? '');
  });
  await mockBackend(page);
  await loginAndOpen(page, '/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'it');
  expect(await page.locator('html').getAttribute('class')).toBeNull();
  const html = await (await page.request.get('/')).text();
  expect(html).not.toContain('[if lt IE');
  expect(html).not.toContain('google-analytics');
  // solo l'italiano viene caricato; il file inglese resta come base per una traduzione
  expect([...new Set(traduzioni)]).toEqual(['it.json']);
  expect((await page.request.get('i18n/en.json')).status()).toBe(200);
  for (const lingua of ['de', 'fr', 'zh-tw']) expect((await page.request.get(`i18n/${lingua}.json`)).status(), lingua).toBe(404);
  // la sessione esposta alla console e' il servizio Angular SessioneAppService con i suoi metodi
  const sessione = await page.evaluate(() => {
    const s = (window as any).missioni.get('sessione');
    return {
      classe: s.constructor.name,
      login: s.account()?.login,
      admin: s.isAdmin(),
      metodi: ['rootValue', 'setRootValue', 'storageGet', 'storageSet', 'storageRemove', 'routeParams', 'broadcast', 'removeToken', 'watch'].every((m) => typeof s[m] === 'function'),
    };
  });
  expect(sessione).toMatchObject({ login: expect.any(String), metodi: true });
  expect(sessione.classe).not.toMatch(/legacy/i);
  expect(errors).toEqual([]);
});

test('pagine in file separati, scaricate in background dopo l\'avvio: poi si aprono senza altri download', async ({ page }) => {
  const errors = collectErrors(page);
  const pezzi = new Set<string>();
  page.on('request', (r) => {
    if (/\/chunk-[\w-]+\.js$/.test(r.url())) pezzi.add(r.url());
  });
  await mockBackend(page);
  await loginAndOpen(page, '/');
  // il codice delle pagine non e' nel bundle iniziale: arriva in file separati subito dopo l'avvio
  await expect.poll(() => pezzi.size).toBeGreaterThan(5);
  await page.waitForLoadState('networkidle');
  const scaricati = pezzi.size;
  // da qui nessun file JavaScript si puo' piu' scaricare: le pagine devono essere gia' pronte
  await page.route(/\/chunk-[\w-]+\.js$/, (route) => route.abort());
  for (const [rotta, componente] of [['/faq', 'app-faq'], ['/elenco-ordini-missione', 'app-elenco-ordini'], ['/settings', 'app-settings'], ['/', 'app-home']]) {
    await page.evaluate((r) => (location.hash = '#' + r), rotta);
    await expect(page.locator(componente)).toHaveCount(1);
  }
  expect(pezzi.size).toBe(scaricati);
  expect(errors).toEqual([]);
});
