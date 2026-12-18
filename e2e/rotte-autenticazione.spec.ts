import { expect, Page, test } from '@playwright/test';

import { COOKIE_TOKEN, loginAndOpen, mockBackend, TEST_TOKEN } from './mock-backend';

// Rotte, sessione e lingua: indirizzi #/percorso, sessione del browser (chiavi ngStorage-*)
// e cookie della lingua.

function collectErrors(page: Page) {
  const errors: string[] = [];
  const ignored = [/apps\.cnr\.it/, /Failed to load resource/];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !ignored.some((re) => re.test(msg.text()))) errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

test('pagina protetta senza login: login con il parametro redirect, poi la pagina richiesta', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page);
  await page.goto('/#/faq');
  await expect.poll(() => page.evaluate(() => location.hash)).toMatch(/^#\/login\?redirect=(%2F|\/)faq$/);
  await expect(page.locator('.iss-banner')).toBeVisible();
  await page.locator('#username').fill('mario.rossi');
  await page.locator('#password').fill('password');
  await page.locator('button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/faq');
  await expect(page.locator('app-faq')).toHaveCount(1);
  await expect(page.locator('.iss-banner')).toBeHidden();
  expect(errors).toEqual([]);
});

test('parametri facoltativi come in ngRoute e indirizzo sconosciuto verso la home', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/');
  const parametri = () => page.evaluate(() => (window as any).missioni.get('sessione').routeParams());

  await page.evaluate(() => (location.hash = '#/annullamento-ordine-missione'));
  await expect(page.locator('app-annullamento-ordine')).toHaveCount(1);
  expect(await parametri()).toEqual({});

  await page.evaluate(() => (location.hash = '#/annullamento-ordine-missione/71/S?da=home'));
  await expect.poll(parametri).toEqual({ idMissione: '71', validazione: 'S', da: 'home' });
  await expect(page.locator('app-annullamento-ordine')).toHaveCount(1);

  await page.evaluate(() => (location.hash = '#/pagina-che-non-esiste'));
  await expect(page.locator('app-home')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/pagina-che-non-esiste');
});

test('cambiando solo i parametri la pagina si ricrea (come ngRoute)', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/');
  await page.evaluate(() => (location.hash = '#/annullamento-rimborso-missione'));
  await expect(page.locator('app-annullamento-rimborso')).toHaveCount(1);
  await page.evaluate(() => ((document.querySelector('app-annullamento-rimborso') as any).__segno = 1));
  await page.evaluate(() => (location.hash = '#/annullamento-rimborso-missione/5'));
  await expect.poll(() => page.evaluate(() => (window as any).missioni.get('sessione').routeParams().idMissione)).toBe('5');
  await expect(page.locator('app-annullamento-rimborso')).toHaveCount(1);
  expect(await page.evaluate(() => (document.querySelector('app-annullamento-rimborso') as any).__segno)).toBeUndefined();
});

test('ricaricando la pagina (F5) la sessione resta: cookie HttpOnly del login, account in ngStorage-account e menu; scaduta torna al login', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page);
  await loginAndOpen(page, '/faq');
  const salvati = async () => ({
    cookie: (await page.context().cookies()).find((c) => c.name === COOKIE_TOKEN)?.value,
    ...(await page.evaluate(() => ({
      scadenza: !!JSON.parse(localStorage.getItem('accesso') ?? 'null')?.expires_at,
      login: JSON.parse(sessionStorage.getItem('ngStorage-account') ?? 'null')?.login,
    }))),
  });
  expect(await salvati()).toEqual({ cookie: TEST_TOKEN, scadenza: true, login: 'mario.rossi' });
  // il token e' solo nel cookie HttpOnly (JavaScript non lo vede); in localStorage c'e' solo la scadenza
  expect(await page.evaluate(() => document.cookie)).not.toContain(TEST_TOKEN);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain(TEST_TOKEN);
  expect((await page.context().cookies()).find((c) => c.name === COOKIE_TOKEN)).toMatchObject({ httpOnly: true, sameSite: 'Strict' });

  await page.reload();
  await expect(page.locator('app-faq')).toHaveCount(1);
  await expect(page.locator('app-menu').getByTestId('menu-esci')).toBeVisible();
  expect(await page.evaluate(() => location.hash)).toBe('#/faq');
  expect(await salvati()).toEqual({ cookie: TEST_TOKEN, scadenza: true, login: 'mario.rossi' });
  await page.waitForLoadState('networkidle');
  expect(await page.evaluate(() => location.hash)).toBe('#/faq');
  expect(errors).toEqual([]);

  // accesso scaduto: si torna al login
  await page.evaluate(() => localStorage.setItem('accesso', JSON.stringify({ expires_at: Date.now() - 1000 })));
  await page.reload();
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('#/login');
});

test('lingua: scelta salvata nel cookie NG_TRANSLATE_LANG_KEY e letta all\'avvio', async ({ page, context }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/');
  const menu = page.locator('app-menu');
  await menu.getByTestId('menu-lingua').click();
  await page.locator('.menu__pannello').getByRole('menuitem', { name: 'Italiano' }).click();
  await expect.poll(async () => (await context.cookies()).find((c) => c.name === 'NG_TRANSLATE_LANG_KEY')?.value).toBe('it');

  // un valore non disponibile nel cookie: si usa l'italiano
  await context.addCookies([{ name: 'NG_TRANSLATE_LANG_KEY', value: 'xx', url: page.url() }]);
  await page.reload();
  await expect(menu.getByTestId('menu-gestione')).toContainText('Gestione');
});

test('Disconnetti e indirizzo protetto: di nuovo il login, sessione e token cancellati, solo voci pubbliche nel menu', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page);
  await loginAndOpen(page, '/');
  const menu = page.locator('app-menu');
  await expect(menu.getByTestId('menu-esci')).toContainText('Disconnetti');
  const logout = page.waitForRequest((r) => r.url().endsWith('/api/logout'));
  await menu.getByTestId('menu-esci').click();
  await logout;
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('#/login');
  expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
  // senza sessione restano solo le voci pubbliche
  await expect(menu.getByTestId('menu-gestione')).toHaveCount(0);
  await expect(menu.getByTestId('menu-lingua')).toBeVisible();
  await expect(page.locator('#username')).toBeVisible();
  expect(
    await page.evaluate(() => ({ accesso: localStorage.getItem('accesso'), account: sessionStorage.getItem('ngStorage-account') })),
  ).toEqual({ accesso: null, account: 'null' });
  // il backend ha cancellato il cookie HttpOnly con il token (POST api/logout)
  await expect.poll(async () => (await page.context().cookies()).some((c) => c.name === COOKIE_TOKEN)).toBe(false);
  await page.evaluate(() => (location.hash = '#/elenco-ordini-missione'));
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('#/login');
  await expect(menu.getByTestId('menu-esci')).toHaveCount(0);
  expect(errors).toEqual([]);
});
