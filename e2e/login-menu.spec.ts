import { expect, Page, test } from '@playwright/test';

import { loginAndOpen, mockBackend } from './mock-backend';

// Pagina di accesso, uscita e barra superiore (app-login, app-logout, app-menu).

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

test('login: credenziali rifiutate mostrano l\'errore, poi l\'accesso riesce', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page);
  let rifiuta = true;
  await page.route(/\/oauth\/token$/, (route) =>
    rifiuta ? route.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"invalid_grant"}' }) : route.fallback(),
  );
  await page.goto('/#/elenco-ordini-missione');
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('#/login');
  const login = page.locator('app-login');
  await expect(login.getByTestId('errore-login')).toHaveCount(0);

  await login.locator('#username').fill('mario.rossi');
  await login.locator('#password').fill('sbagliata');
  await login.locator('button[type="submit"]').click();
  await expect(login.getByTestId('errore-login')).toBeVisible();
  // titolo in grassetto dal template, testi tradotti senza HTML
  await expect(login.getByTestId('errore-login').locator('strong')).toHaveText('Accesso Fallito!');
  await expect(login.getByTestId('errore-login')).not.toContainText('<strong>');
  await expect(page.locator('app-menu').getByTestId('menu-gestione')).toHaveCount(0);

  // Invio dalla password: stessa azione del pulsante, e si torna alla pagina richiesta
  rifiuta = false;
  await login.locator('#password').fill('password');
  await login.locator('#password').press('Enter');
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/elenco-ordini-missione');
  await expect(page.locator('app-elenco-ordini')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('login con Keycloak: la form non si mostra e nel menu non c\'e\' Disconnetti', async ({ page }) => {
  await mockBackend(page);
  await page.route(/\/api\/profile\/info$/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ keycloakEnabled: true, activeProfiles: [] }) }),
  );
  await page.goto('/#/login');
  await expect.poll(() => page.evaluate(() => (window as unknown as { missioni: any }).missioni.get('sessione').rootValue('isUserKeycloak'))).toBe(true);
  await expect(page.locator('app-login .login')).toHaveCount(0);
  await expect(page.locator('#username')).toHaveCount(0);
  await expect(page.locator('app-menu').getByTestId('menu-esci')).toHaveCount(0);
});

test('Disconnetti: esce, cancella il token e torna al login', async ({ page }) => {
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
  await expect(menu.getByTestId('menu-esci')).toHaveCount(0);
  await expect(menu.getByTestId('menu-lingua')).toBeVisible();
  await expect(page.locator('#username')).toBeVisible();
  expect(errors).toEqual([]);
});

test('menu: voci da utente e lingua corrente evidenziata', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page);
  await loginAndOpen(page, '/');
  const menu = page.locator('app-menu');
  for (const href of ['#/', '#/manual', '#/faq']) {
    await expect(menu.locator(`a[href="${href}"]`).last(), href).toBeVisible();
  }
  await expect(menu.getByTestId('menu-anagrafiche')).toBeVisible();
  // utente senza ruolo di amministratore: niente Administration e niente voci di amministrazione in Gestione
  await expect(menu.getByTestId('menu-admin')).toHaveCount(0);
  await menu.getByTestId('menu-gestione').click();
  const pannello = page.locator('.mat-mdc-menu-panel');
  await expect(pannello.locator('a[href="#/rimborso-missione"]')).toBeVisible();
  await expect(pannello.locator('a[href="#/settings"]')).toHaveCount(0);
  await pannello.locator('a[href="#/faq"], a[href="#/elenco-rimborsi-missione"]').click();
  await expect(page.locator('app-elenco-rimborsi')).toHaveCount(1);

  await menu.getByTestId('menu-lingua').click();
  const italiano = pannello.getByRole('menuitem', { name: 'Italiano' });
  await expect(italiano).toHaveAttribute('aria-current', 'true');
  await italiano.click();
  await expect(pannello).toHaveCount(0);
  await expect(menu.getByTestId('menu-gestione')).toContainText('Gestione');
  expect(errors).toEqual([]);
});

test('menu su telefono: le voci si aprono e si chiudono con il pulsante a tre righe', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await mockBackend(page);
  await loginAndOpen(page, '/');
  const menu = page.locator('app-menu');
  const apri = menu.getByTestId('menu-apri');
  await expect(apri).toBeVisible();
  await expect(menu.locator('#navbar-collapse')).toBeHidden();
  await apri.click();
  await expect(apri).toHaveAttribute('aria-expanded', 'true');
  await expect(menu.locator('#navbar-collapse')).toBeVisible();
  await menu.locator('a[href="#/faq"]').click();
  await expect(page.locator('app-faq')).toHaveCount(1);
  await expect(menu.locator('#navbar-collapse')).toBeHidden();

  await apri.click();
  await menu.getByTestId('menu-gestione').click();
  await page.locator('.mat-mdc-menu-panel a[href="#/elenco-ordini-missione"]').click();
  await expect(page.locator('app-elenco-ordini')).toHaveCount(1);
  await expect(menu.locator('#navbar-collapse')).toBeHidden();

  // pannello laterale di Bootstrap Italia: si chiude anche con Esc e con il pulsante di chiusura
  await apri.click();
  await expect(menu.locator('#navbar-collapse')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu.locator('#navbar-collapse')).toBeHidden();
  await expect(apri).toHaveAttribute('aria-expanded', 'false');
  await apri.click();
  await menu.getByRole('button', { name: 'Chiudi il menu' }).click();
  await expect(menu.locator('#navbar-collapse')).toBeHidden();
  // la fascia slim resta nello schermo: Lingua e Disconnetti sempre raggiungibili
  await expect(menu.getByTestId('menu-lingua')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('menu: ordini da rendere definitivi solo per chi e\' abilitato (account.abilitatoRendereDefinitivo)', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/');
  const menu = page.locator('app-menu');
  const pannello = page.locator('.mat-mdc-menu-panel');
  await menu.getByTestId('menu-gestione').click();
  await expect(pannello.locator('a[href="#/elenco-ordini-missione"]')).toBeVisible();
  await expect(pannello.locator('a[href="#/ordini-missione-da-rendere-definitivi"]')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Session.create imposta il flag quando una delle UO dell'utente ha rendi_definitivo = 'S'
  await page.evaluate(() => {
    const sessione = (window as unknown as { missioni: any }).missioni.get('sessione');
    const account = sessione.rootValue('account');
    account.abilitatoRendereDefinitivo = true;
    sessione.setRootValue('account', account);
  });
  await menu.getByTestId('menu-gestione').click();
  await expect(pannello.locator('a[href="#/ordini-missione-da-rendere-definitivi"]')).toBeVisible();
});

/**
 * Stub dello script SSO del CNR (create-cnr-sso-menu.js): come quello vero aggiunge i pulsanti "app" e "utente"
 * nel contenitore indicato e apre i menu con i popover di Bootstrap 3 (plugin jQuery).
 */
const SSO_STUB = `
window.CreateSsoCnrMenu = {
  chiamate: [],
  crea: function (target, id, testo, contenuto, opzioni) {
    var $ = window.jQuery;
    var li = $('<li class="sso-voce"><a href="javascript:void(0)" id="' + id + '">' + testo + '</a></li>');
    $(target).append(li);
    li.find('a').popover({ html: true, placement: opzioni.placement, content: contenuto, trigger: 'click', container: 'body' });
    this.chiamate.push({ target: target, id: id, opzioni: opzioni });
  },
  createAppsMenuAndButton: function (target, opzioni) {
    this.crea(target, 'sso-apps', 'App', '<div class="sso-apps">Applicazioni CNR</div>', opzioni);
  },
  createUserMenuAndButton: function (target, opzioni) {
    this.crea(target, 'sso-utente', opzioni.name, '<div class="sso-utente">' + opzioni.login + '</div>', opzioni);
  }
};`;

test('login con Keycloak: il menu SSO del CNR si aggancia al menu e apre i suoi popover Bootstrap', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page);
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: SSO_STUB }));
  await page.route(/\/api\/profile\/info$/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ keycloakEnabled: true, activeProfiles: [] }) }),
  );
  await page.route(/\/api\/current-account$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ uid: 'mario.rossi', nome: 'Mario', cognome: 'Rossi', email_comunicazioni: 'm@r.it', roles: ['ROLE_USER'],
        profilo: 'RICERCATORE', struttura_appartenenza: '000.123', matricola: '12345', comune_residenza: 'ROMA', codice_fiscale: 'RSSMRA75E14H501X' }),
    }),
  );
  // terzo per compenso di SIGLA: dipendente
  await page.route(/\/api\/rest\/terzoPerCompenso/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ elements: [{ ti_dipendente_altro: 'D' }] }) }),
  );
  await page.goto('/#/login');
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/');
  // il menu si crea quando sso-cnr.js e lo script del CNR sono scaricati, subito dopo l'accesso
  await expect.poll(() => page.evaluate(() => (window as any).CreateSsoCnrMenu?.chiamate?.length ?? 0)).toBe(2);
  const chiamate = await page.evaluate(() => (window as any).CreateSsoCnrMenu.chiamate);
  expect(chiamate.map((c: { target: string; id: string }) => [c.target, c.id])).toEqual([
    ['#navbar-collapse > ul', 'sso-apps'],
    ['#navbar-collapse > ul', 'sso-utente'],
  ]);
  // i pulsanti sono dentro il menu dell'applicazione e il popover si apre e si chiude
  const utente = page.locator('#navbar-collapse > ul #sso-utente');
  await expect(utente).toBeVisible();
  await utente.click();
  await expect(page.locator('.popover .sso-utente')).toHaveText('mario.rossi');
  await utente.click();
  await expect(page.locator('.popover')).toHaveCount(0);
  // jQuery e i plugin Bootstrap del menu arrivano da sso-cnr.js, scaricato solo ora; gli stili da sso-cnr.css
  const plugin = await page.evaluate(() => {
    const fn = (window as unknown as { jQuery: { fn: Record<string, unknown> } }).jQuery.fn;
    return ['popover', 'tooltip', 'dropdown', 'collapse', 'modal', 'carousel'].map((n) => typeof fn[n]);
  });
  expect(plugin).toEqual(['function', 'function', 'function', 'function', 'undefined', 'undefined']);
  await expect(page.locator('link[rel=stylesheet][href$="sso-cnr.css"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('login con Keycloak: se lo script del CNR non si carica l\'accesso prosegue senza i pulsanti SSO', async ({ page }) => {
  const avvisi: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'warning') avvisi.push(m.text());
  });
  page.on('pageerror', (e) => avvisi.push(`pageerror: ${e.message}`));
  await mockBackend(page);
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 404, body: '' }));
  await page.route(/\/api\/profile\/info$/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ keycloakEnabled: true, activeProfiles: [] }) }),
  );
  await page.route(/\/api\/current-account$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ uid: 'mario.rossi', nome: 'Mario', cognome: 'Rossi', email_comunicazioni: 'm@r.it', roles: ['ROLE_USER'],
        profilo: 'RICERCATORE', struttura_appartenenza: '000.123', matricola: '12345', comune_residenza: 'ROMA', codice_fiscale: 'RSSMRA75E14H501X' }),
    }),
  );
  await page.route(/\/api\/rest\/terzoPerCompenso/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ elements: [{ ti_dipendente_altro: 'D' }] }) }),
  );
  await page.goto('/#/login');
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/');
  await expect(page.locator('app-home')).toHaveCount(1);
  await expect.poll(() => avvisi.some((a) => a.includes('Menu SSO del CNR non disponibile'))).toBe(true);
  expect(avvisi.filter((a) => a.startsWith('pageerror'))).toEqual([]);
  await expect(page.locator('#sso-utente, #sso-apps')).toHaveCount(0);
});
