import { expect, Page, Route, test } from '@playwright/test';

import { loginAndOpen, mockBackend, TEST_ACCOUNT } from './mock-backend';

/**
 * Pagine dell'account (Settings, Password, Register) e di amministrazione (Metrics, Health, Configuration,
 * Audits, Logs) ripristinate in Angular Material, menu Anagrafiche e banner.
 */

const ADMIN = { ...TEST_ACCOUNT, roles: ['ROLE_USER', 'ROLE_ADMIN'] };

function collectErrors(page: Page) {
  const errors: string[] = [];
  const ignored = [/apps\.cnr\.it/, /Failed to load resource/];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !ignored.some((re) => re.test(msg.text()))) errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

test('menu: Anagrafiche mostra Auto Propria e Dati Patente, Gestione e Administration hanno tutte le voci', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page, { account: ADMIN });
  await loginAndOpen(page, '/');
  const nav = page.locator('app-menu nav');
  // i menu Material si aprono in un pannello sopra la pagina (overlay)
  const pannello = page.locator('.mat-mdc-menu-panel');

  await nav.getByText('Anagrafiche', { exact: false }).first().click();
  const anagrafiche = pannello.locator('a[href="#/autoPropria"], a[href="#/datiPatente"]');
  await expect(anagrafiche).toHaveCount(2);
  await expect(anagrafiche.first()).toBeVisible();
  await pannello.locator('a[href="#/datiPatente"]').click();
  await expect(page.locator('app-dati-patente')).toHaveCount(1);
  await expect(pannello).toHaveCount(0);

  await nav.getByTestId('menu-gestione').click();
  for (const href of ['#/config', '#/settings', '#/password', '#/register', '#/ordine-missione', '#/elenco-ordini-missione',
    '#/rimborso-missione', '#/elenco-rimborsi-missione', '#/annullamento-ordine-missione', '#/annullamento-rimborso-missione']) {
    await expect(pannello.locator(`a[href="${href}"]`), href).toHaveCount(1);
  }
  // l'utente di prova non e' abilitato a rendere definitivi gli ordini, e e' gia' autenticato
  await expect(pannello.locator('a[href="#/ordini-missione-da-rendere-definitivi"]')).toHaveCount(0);
  await expect(pannello.locator('a[href="#/login"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(pannello).toHaveCount(0);

  await nav.getByTestId('menu-admin').click();
  for (const href of ['#/metrics', '#/health', '#/configuration', '#/audits', '#/logs', 'swagger-ui/index.html']) {
    await expect(pannello.locator(`a[href="${href}"]`), href).toHaveCount(1);
  }
  await expect(pannello.locator('a[href="swagger-ui/index.html"]')).toHaveAttribute('target', '_blank');
  expect(errors).toEqual([]);
});

test('banner: immagine intera in home e sopra la form di login', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/#/');
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('#/login');
  const img = page.locator('.iss-banner img');
  await expect(img).toBeVisible();
  // l'immagine e' in proporzione (non ritagliata) e la cornice mostra tutta la parte disegnata
  // (il PNG ha 80px trasparenti sopra e 87px sotto su 598)
  const proporzioni = () =>
    img.evaluate((el: HTMLImageElement) => {
      const cornice = el.parentElement!;
      const n = el.naturalHeight / el.naturalWidth;
      return { r: el.clientHeight / el.clientWidth, n, visibile: cornice.clientHeight / cornice.clientWidth, disegno: (n * (598 - 167)) / 598 };
    });
  await expect.poll(async () => (await proporzioni()).n).toBeGreaterThan(0);
  let p = await proporzioni();
  expect(Math.abs(p.r - p.n)).toBeLessThan(0.01);
  expect(Math.abs(p.visibile - p.disegno)).toBeLessThan(0.005);

  await page.locator('#username').fill('mario.rossi');
  await page.locator('#password').fill('password');
  await page.locator('.login button[type="submit"]').click();
  await expect(page.locator('app-home')).toHaveCount(1);
  await expect(img).toBeVisible();
  p = await proporzioni();
  expect(Math.abs(p.r - p.n)).toBeLessThan(0.01);
  expect(Math.abs(p.visibile - p.disegno)).toBeLessThan(0.005);
  // nelle altre pagine il banner non c'e'
  await page.evaluate(() => (location.hash = '#/faq'));
  await expect(img).toBeHidden();
});

test('settings: legge e salva i dati, con errore per e-mail gia\' usata', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page, { account: { ...ADMIN, firstName: 'Mario', lastName: 'Rossi', email: 'mario.rossi@iss.it' } });
  const salvati: unknown[] = [];
  let rispostaErrore = false;
  await loginAndOpen(page, '/');
  await page.route(/\/api\/current-account$/, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    salvati.push(route.request().postDataJSON());
    return rispostaErrore
      ? route.fulfill({ status: 400, contentType: 'text/plain', body: 'e-mail address already in use' })
      : route.fulfill({ status: 200, body: '' });
  });
  await page.evaluate(() => (location.hash = '#/settings'));

  const settings = page.locator('app-settings');
  await expect(settings.locator('h2')).toContainText(ADMIN.login);
  await expect(settings.getByTestId('firstName')).toHaveValue('Mario');
  await expect(settings.getByTestId('email')).toHaveValue('mario.rossi@iss.it');

  await settings.getByTestId('email').fill('non-valida');
  await expect(settings.getByTestId('salva')).toBeDisabled();
  await settings.getByTestId('email').fill('m.rossi@iss.it');
  await settings.getByTestId('salva').click();
  await expect(settings.getByTestId('esito-ok')).toBeVisible();
  expect(salvati[0]).toMatchObject({ login: ADMIN.login, firstName: 'Mario', email: 'm.rossi@iss.it' });

  rispostaErrore = true;
  await settings.getByTestId('salva').click();
  await expect(settings.getByTestId('esito-email')).toBeVisible();
  await expect(settings.getByTestId('esito-ok')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('password: controlla che coincidano, mostra la robustezza e invia la nuova password', async ({ page }) => {
  await mockBackend(page, { account: ADMIN });
  const inviate: (string | null)[] = [];
  await page.route(/\/app\/rest\/account\/change_password$/, (route) => {
    inviate.push(route.request().postData());
    return route.fulfill({ status: 200, body: '' });
  });
  await loginAndOpen(page, '/');
  await page.evaluate(() => (location.hash = '#/password'));
  const pagina = page.locator('app-password');
  await expect(pagina.locator('h2')).toContainText(ADMIN.login);

  // scala della barra di robustezza: solo minuscole = 1 tacca, password varia e lunga = 5
  await pagina.getByTestId('password').fill('abcdefg');
  await expect(pagina.getByTestId('forza-password')).toHaveAttribute('data-tacche', '1');
  await pagina.getByTestId('password').fill('Segreta1!x');
  await expect(pagina.getByTestId('forza-password')).toHaveAttribute('data-tacche', '5');
  await pagina.getByTestId('confirmPassword').fill('Diversa1!x');
  await pagina.getByTestId('salva').click();
  await expect(pagina.getByTestId('esito-diverse')).toBeVisible();
  expect(inviate).toEqual([]);

  await pagina.getByTestId('confirmPassword').fill('Segreta1!x');
  await pagina.getByTestId('salva').click();
  await expect(pagina.getByTestId('esito-ok')).toBeVisible();
  await expect(pagina.getByTestId('esito-diverse')).toHaveCount(0);
  expect(inviate).toEqual(['Segreta1!x']);
});

test('register: valida il login e gestisce login gia\' registrato', async ({ page }) => {
  await mockBackend(page, { account: ADMIN });
  const richieste: Record<string, unknown>[] = [];
  await page.route(/\/api\/register$/, (route) => {
    const body = route.request().postDataJSON();
    richieste.push(body);
    return body.login === 'esistente'
      ? route.fulfill({ status: 400, contentType: 'text/plain', body: 'login already in use' })
      : route.fulfill({ status: 201, body: '' });
  });
  await loginAndOpen(page, '/');
  await page.evaluate(() => (location.hash = '#/register'));
  const pagina = page.locator('app-register');

  await pagina.getByTestId('login').fill('Maiuscole');
  await pagina.getByTestId('firstName').fill('Anna');
  await pagina.getByTestId('lastName').fill('Bianchi');
  await pagina.getByTestId('email').fill('anna.bianchi@iss.it');
  await pagina.getByTestId('password').fill('abcde');
  await pagina.getByTestId('confirmPassword').fill('abcde');
  await expect(pagina.getByTestId('registra')).toBeDisabled();

  await pagina.getByTestId('login').fill('esistente');
  await pagina.getByTestId('registra').click();
  await expect(pagina.getByTestId('esito-login')).toBeVisible();
  expect(richieste[0]).toMatchObject({ login: 'esistente', firstName: 'Anna', email: 'anna.bianchi@iss.it', password: 'abcde', langKey: 'it' });
  expect(richieste[0]).not.toHaveProperty('confirmPassword');

  await pagina.getByTestId('login').fill('annabianchi');
  await pagina.getByTestId('registra').click();
  await expect(pagina.getByTestId('esito-ok')).toBeVisible();
  await expect(pagina.locator('form')).toHaveCount(0);
});

test('amministrazione: metrics, health, configuration, logs e audits con gli endpoint di Spring Boot 3 (/management)', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page, { account: ADMIN });
  const livelli: unknown[] = [];
  const audits: URL[] = [];
  const loggers: Record<string, { configuredLevel: string | null; effectiveLevel: string }> = {
    'it.cnr.si.missioni': { configuredLevel: null, effectiveLevel: 'INFO' },
    'org.hibernate': { configuredLevel: 'WARN', effectiveLevel: 'WARN' },
  };
  // Micrometer: /management/metrics/{nome}?tag=k:v
  const misure: Record<string, { measurements: { statistic: string; value: number }[]; availableTags?: { tag: string; values: string[] }[] }> = {
    'jvm.memory.used|area:heap': { measurements: [{ statistic: 'VALUE', value: 250000000 }] },
    'jvm.memory.max|area:heap': { measurements: [{ statistic: 'VALUE', value: 1000000000 }] },
    'jvm.threads.live|': { measurements: [{ statistic: 'VALUE', value: 40 }] },
    'jvm.threads.states|state:runnable': { measurements: [{ statistic: 'VALUE', value: 10 }] },
    'process.uptime|': { measurements: [{ statistic: 'VALUE', value: 60 }] },
    'http.server.requests|': {
      measurements: [{ statistic: 'COUNT', value: 100 }, { statistic: 'TOTAL_TIME', value: 2 }, { statistic: 'MAX', value: 0.3 }],
      availableTags: [{ tag: 'uri', values: ['/api/rest/ordineMissione/list', '/actuator/x', '/**'] }],
    },
    'http.server.requests|status:200': { measurements: [{ statistic: 'COUNT', value: 90 }] },
    'http.server.requests|uri:/api/rest/ordineMissione/list': {
      measurements: [{ statistic: 'COUNT', value: 7 }, { statistic: 'TOTAL_TIME', value: 0.084 }, { statistic: 'MAX', value: 0.05 }],
    },
    'http.server.requests.active|': { measurements: [{ statistic: 'ACTIVE_TASKS', value: 2 }] },
  };
  await page.route(/\/management\/metrics\/[^/?]+/, (route) => {
    const u = new URL(route.request().url());
    const nome = decodeURIComponent(u.pathname.split('/').pop()!);
    const m = misure[`${nome}|${u.searchParams.getAll('tag').join(',')}`];
    return m ? json(route, { name: nome, ...m }) : json(route, { status: 404 }, 404);
  });
  await page.route(/\/management\/threaddump$/, (route) =>
    json(route, {
      threads: [
        { threadName: 'main', threadId: 1, threadState: 'RUNNABLE', stackTrace: [{ className: 'A', methodName: 'run', fileName: 'A.java', lineNumber: 3 }] },
        { threadName: 'pool-1', threadId: 2, threadState: 'WAITING', stackTrace: [] },
      ],
    }),
  );
  await page.route(/\/management\/health$/, (route) =>
    json(route, { status: 'DOWN', components: { db: { status: 'UP' }, mail: { status: 'DOWN', details: { error: 'Connessione SMTP rifiutata' } } } }, 503),
  );
  await page.route(/\/management\/configprops$/, (route) =>
    json(route, {
      contexts: {
        sprint: {
          beans: { b: { prefix: 'spring.datasource', properties: { url: 'jdbc:x' } }, a: { prefix: 'cache', properties: { ttl: 60 } } },
        },
      },
    }),
  );
  await page.route(/\/management\/loggers(\/.*)?$/, (route) => {
    if (route.request().method() === 'POST') {
      const name = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop()!);
      const b = route.request().postDataJSON();
      livelli.push({ name, ...b });
      loggers[name] = { configuredLevel: b.configuredLevel, effectiveLevel: b.configuredLevel };
      return route.fulfill({ status: 204, body: '' });
    }
    return json(route, { levels: ['OFF', 'ERROR', 'WARN', 'INFO', 'DEBUG', 'TRACE'], loggers });
  });
  await page.route(/\/management\/auditevents/, (route) => {
    audits.push(new URL(route.request().url()));
    return json(route, {
      events: [
        { timestamp: '2026-11-30T10:00:00Z', principal: 'admin', type: 'AUTHENTICATION_SUCCESS', data: { details: { remoteAddress: '10.0.0.1' } } },
        { timestamp: '2099-01-01T10:00:00Z', principal: 'futuro', type: 'X', data: {} },
      ],
    });
  });
  // gli URL non piu' esposti dal backend non devono essere chiamati
  const vecchi: string[] = [];
  await page.route(/\/(metrics\/metrics|dump|app\/rest\/logs|app\/rest\/audits\/byDates)(\?|$)/, (route) => {
    vecchi.push(route.request().url());
    return route.fulfill({ status: 404, body: '' });
  });
  await loginAndOpen(page, '/');

  // Metrics
  await page.evaluate(() => (location.hash = '#/metrics'));
  const metrics = page.locator('app-metrics');
  await expect(metrics.getByTestId('memoria')).toContainText('250M / 1000M (25%)');
  await expect(metrics.getByTestId('thread')).toContainText('(Total: 40)');
  await expect(metrics.getByTestId('http')).toContainText('100');
  await expect(metrics.getByTestId('http')).toContainText('90');
  await expect(metrics.getByTestId('servizi')).toContainText('/api/rest/ordineMissione/list');
  await expect(metrics.getByTestId('servizi')).toContainText('12'); // media 0,012 s → 12 ms
  await expect(metrics.getByTestId('servizi')).not.toContainText('/actuator/x');
  await metrics.getByTestId('apri-dump').click();
  await expect(metrics.getByTestId('dump')).toContainText('main');
  const inAttesa = metrics.getByTestId('filtro-thread').getByRole('button', { name: /In attesa · 1/ });
  await inAttesa.click();
  await expect(inAttesa).toHaveAttribute('aria-pressed', 'true');
  await expect(metrics.getByTestId('dump')).not.toContainText('main');
  await expect(metrics.getByTestId('dump')).toContainText('pool-1');

  // Health: la risposta 503 mostra comunque il dettaglio
  await page.evaluate(() => (location.hash = '#/health'));
  const health = page.locator('app-health');
  await expect(health.getByTestId('tabella').locator('tbody tr')).toHaveCount(2);
  await expect(health.getByTestId('tabella')).toContainText('Database');
  await health.getByRole('button', { name: 'Stack trace' }).click();
  await expect(health).toContainText('Connessione SMTP rifiutata');

  // Configuration: ordinata per prefisso e filtrabile
  await page.evaluate(() => (location.hash = '#/configuration'));
  const conf = page.locator('app-configuration');
  await expect(conf.getByTestId('tabella').locator('tbody tr').first()).toContainText('cache');
  await conf.getByTestId('filtro').fill('jdbc');
  await expect(conf.getByTestId('tabella').locator('tbody tr')).toHaveCount(1);
  await expect(conf.getByTestId('tabella')).toContainText('spring.datasource');

  // Logs: cambio livello con POST /management/loggers/{nome} e rilettura
  await page.evaluate(() => (location.hash = '#/logs'));
  const logs = page.locator('app-logs');
  await expect(logs.getByTestId('totale')).toContainText('2');
  // radio nativi del gruppo di pulsanti di Bootstrap Italia: si sceglie il livello dalla sua etichetta
  const hibernate = logs.getByTestId('tabella').locator('tr', { hasText: 'org.hibernate' });
  await hibernate.locator('label', { hasText: 'DEBUG' }).click();
  await expect.poll(() => livelli).toEqual([{ name: 'org.hibernate', configuredLevel: 'DEBUG' }]);
  await expect(hibernate.getByRole('radio', { name: 'DEBUG' })).toBeChecked();
  await expect(hibernate.getByRole('radiogroup', { name: 'org.hibernate' })).toBeVisible();

  // Audits: da un mese fa a domani (eventi oltre 'a' esclusi), nuova ricerca al cambio data
  await page.evaluate(() => (location.hash = '#/audits'));
  const pagAudits = page.locator('app-audits');
  await expect(pagAudits.getByTestId('tabella').locator('tbody tr')).toHaveCount(1);
  await expect(pagAudits.getByTestId('tabella')).toContainText('10.0.0.1');
  await expect(pagAudits.getByTestId('tabella')).not.toContainText('futuro');
  expect(audits[0].searchParams.get('after')).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  await pagAudits.getByTestId('da').fill('2026-01-01');
  await expect.poll(() => audits.at(-1)?.searchParams.get('after')).toBe(await page.evaluate(() => new Date('2026-01-01T00:00:00').toISOString()));
  expect(vecchi).toEqual([]);
  expect(errors).toEqual([]);
});
