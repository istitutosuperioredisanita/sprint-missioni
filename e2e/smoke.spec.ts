import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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
  await expect(faq.locator('.accordion-item')).toHaveCount(TEST_FAQ.length);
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

test('intestazione e piede di Bootstrap Italia, banner solo in home, sezioni arrotondate', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/');
  // intestazione: fascia slim blu scuro, fascia centrale e barra di navigazione blu #0066CC; voce della pagina corrente
  await expect(page.locator('app-menu .it-header-slim-wrapper')).toHaveCSS('background-color', 'rgb(0, 89, 179)');
  await expect(page.locator('app-menu .it-header-center-wrapper')).toHaveCSS('background-color', 'rgb(0, 102, 204)');
  await expect(page.locator('app-menu .it-header-navbar-wrapper')).toHaveCSS('background-color', 'rgb(0, 102, 204)');
  await expect(page.locator('app-menu nav .nav-link[aria-current="page"]')).toHaveAttribute('href', '#/');
  await expect(page.locator('footer.it-footer .it-footer-main')).toBeVisible();
  await expect(page.locator('.iss-banner')).toBeVisible();

  await page.evaluate(() => (location.hash = '#/rimborso-missione'));
  await expect(page.locator('.iss-banner')).toBeHidden();
  // il rimborso ha le sezioni a card di Bootstrap Italia come le altre pagine: angoli 4px, titolo su fondo bianco
  const sezione = page.locator('.vista .sezione:visible').first();
  await expect(sezione).toHaveCSS('border-radius', '4px');
  await expect(sezione.locator('.sezione__titolo')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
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

test('icone SVG di Bootstrap Italia e caratteri inclusi nella build (niente font di icone, glyphicon o Font Awesome)', async ({ page }) => {
  const errors = collectErrors(page);
  const font: string[] = [];
  page.on('request', (r) => {
    if (/\.(woff2?|ttf|eot)(\?|$)/.test(r.url())) font.push(new URL(r.url()).pathname);
  });
  await mockBackend(page);
  await loginAndOpen(page, '/');
  await page.locator('app-menu').getByTestId('menu-anagrafiche').click();
  const icona = page.locator('.menu__pannello app-icona[data-icona="directions_car"]');
  await expect(icona).toBeVisible();
  await expect(icona.locator('use')).toHaveAttribute('href', 'images/icone-missioni.svg#mi-auto');
  await expect(icona).toHaveCSS('width', '20px');
  // Auto Propria e Dati Patente con le icone dell'applicazione, come le schede dell'autorizzazione all'auto propria
  await expect(page.locator('.menu__pannello a[href="#/datiPatente"] app-icona use')).toHaveAttribute('href', 'images/icone-missioni.svg#mi-patente');
  // nessun componente usa piu' Angular Material (mat-*, mdc-*), glyphicon o Font Awesome
  expect(await page.locator('[class*="mat-"], [class*="mdc-"], mat-icon, .glyphicon, .fa').count()).toBe(0);
  // solo i caratteri di Bootstrap Italia (Titillium Web, Roboto Mono, Lora), dalla build e senza CDN
  expect(font.length).toBeGreaterThan(0);
  expect(font.every((f) => /\/media\/(titillium-web|roboto-mono|lora)-[a-z0-9_-]*?-?[A-Z0-9]+\.woff2$/.test(f)), font.join()).toBe(true);
  for (const url of ['styles/bootstrap.css', 'styles/font-awesome.css', 'styles/missioni.css', 'fonts/fontawesome-webfont.woff']) {
    expect((await page.request.get(url)).status(), url).toBe(404);
  }
  expect(errors).toEqual([]);
});

test('icone di Bootstrap Italia: lo sprite e\' servito dalla build e contiene tutte le icone usate', async ({ page }) => {
  const sprite = await (await page.request.get('bootstrap-italia/svg/sprites.svg')).text();
  const nelloSprite = new Set([...sprite.matchAll(/id="(it-[a-z0-9-]+)"/g)].map((m) => m[1]));
  expect(nelloSprite.size).toBeGreaterThan(100);
  // tutte le icone della tabella di app-icona (nomi Material -> nomi Bootstrap Italia)
  const sorgente = readFileSync(join(__dirname, '../src/main/webapp/app/shared/icona/icona.component.ts'), 'utf8');
  const tabella = [...sorgente.matchAll(/^\s+[a-z_]+: '(it-[a-z0-9-]+)',$/gm)].map((m) => m[1]);
  expect(tabella.length).toBeGreaterThan(50);
  expect(tabella.filter((n) => !nelloSprite.has(n))).toEqual([]);
  // icone dell'applicazione (patente, auto, percorso): nello sprite images/icone-missioni.svg
  const spriteMissioni = await (await page.request.get('images/icone-missioni.svg')).text();
  const inMissioni = new Set([...spriteMissioni.matchAll(/id="(mi-[a-z0-9-]+)"/g)].map((m) => m[1]));
  const tabellaMi = [...sorgente.matchAll(/^\s+[a-z_]+: '(mi-[a-z0-9-]+)',$/gm)].map((m) => m[1]);
  expect(tabellaMi.length).toBeGreaterThan(0);
  expect(tabellaMi.filter((n) => !inMissioni.has(n))).toEqual([]);
  // e quelle mostrate nell'intestazione
  await mockBackend(page);
  await loginAndOpen(page, '/');
  const usate = await page.locator('app-menu use').evaluateAll((u) => u.map((e) => e.getAttribute('href')!.split('#')[1]));
  expect(usate.length).toBeGreaterThan(0);
  expect(usate.filter((n) => !nelloSprite.has(n) && !inMissioni.has(n))).toEqual([]);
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

test('piede sempre in fondo: nelle pagine corte tocca il fondo della finestra, nelle lunghe viene dopo il contenuto', async ({ page }) => {
  await mockBackend(page);
  await page.setViewportSize({ width: 1280, height: 1200 });
  await loginAndOpen(page, '/manual');
  for (const percorso of ['/manual', '/datiPatente', '/settings', '/error']) {
    await page.goto(`/#${percorso}`);
    await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#${percorso}`);
    await expect(page.locator('main#contenuto')).not.toBeEmpty();
    const misure = await page.evaluate(() => {
      const piede = document.querySelector('footer.it-footer')!.getBoundingClientRect();
      const main = document.querySelector('main#contenuto')!.getBoundingClientRect();
      return { fondoPiede: Math.round(piede.bottom), finestra: window.innerHeight, fondoMain: Math.round(main.bottom), cimaPiede: Math.round(piede.top) };
    });
    // nessuno spazio vuoto sotto il piede, e il piede non copre la pagina
    expect(misure.fondoPiede, percorso).toBe(misure.finestra);
    expect(misure.cimaPiede, percorso).toBeGreaterThanOrEqual(misure.fondoMain);
  }

  // pagina piu' alta della finestra: il piede segue il contenuto, la pagina scorre
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto('/#/elenco-ordini-missione');
  await expect(page.locator('app-elenco-ordini')).toBeVisible();
  const lunga = await page.evaluate(() => {
    const piede = document.querySelector('footer.it-footer')!.getBoundingClientRect();
    const main = document.querySelector('main#contenuto')!.getBoundingClientRect();
    return { cimaPiede: piede.top, fondoMain: main.bottom, alto: document.documentElement.scrollHeight, finestra: window.innerHeight };
  });
  expect(lunga.alto).toBeGreaterThan(lunga.finestra);
  expect(lunga.cimaPiede).toBeGreaterThanOrEqual(lunga.fondoMain);
});
