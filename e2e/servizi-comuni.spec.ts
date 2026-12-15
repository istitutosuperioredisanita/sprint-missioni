import { expect, Page, test } from '@playwright/test';

import { chiudiNotifica, loginAndOpen, mockBackend } from './mock-backend';

// Servizi comuni: finestre dei messaggi, costanti, date e ProxyService, raggiungibili
// per nome da window.missioni.

function collectErrors(page: Page) {
  const errors: string[] = [];
  const ignored = [/apps\.cnr\.it/, /Failed to load resource/];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !ignored.some((re) => re.test(msg.text()))) errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

/** Esegue codice con i servizi dell'applicazione (window.missioni), registrati per nome. */
function conInjector<T>(page: Page, fn: (injector: any, arg: any) => T, arg?: unknown) {
  return page.evaluate(
    ({ codice, arg }) => {
      const injector = (window as any).missioni;
      return new Function('injector', 'arg', `return (${codice})(injector, arg);`)(injector, arg);
    },
    { codice: fn.toString(), arg },
  );
}

const dialogo = (page: Page) => page.locator('cdk-dialog-container');

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

test('ui: errore, conferma con Annulla e con Conferma (oggetto passato alla callback)', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page);
  await loginAndOpen(page, '/');

  await conInjector(page, (i) => i.get('ui').error('Importo non valido<br>riprovare'));
  await expect(dialogo(page)).toContainText('Errore');
  await expect(dialogo(page).getByTestId('testo-messaggio')).toHaveText('Importo non validoriprovare');
  await expect(dialogo(page).getByTestId('icona-messaggio')).toHaveAttribute('data-icona', 'cancel');
  await expect(dialogo(page).getByTestId('icona-messaggio').locator('use')).toHaveAttribute('href', 'bootstrap-italia/svg/sprites.svg#it-close-circle');
  await expect(dialogo(page).getByTestId('conferma-messaggio')).toHaveCount(0);
  await dialogo(page).getByTestId('chiudi-messaggio').click();
  await expect(dialogo(page)).toHaveCount(0);

  await conInjector(page, (i) => {
    (window as any).chiamate = [];
    i.get('ui').confirmCRUD('Confermi l\'eliminazione?', (o: unknown) => (window as any).chiamate.push(o), { id: 7 });
  });
  await expect(dialogo(page)).toContainText('Richiesta');
  await dialogo(page).getByTestId('annulla-messaggio').click();
  await expect(dialogo(page)).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).chiamate)).toEqual([]);

  await conInjector(page, (i) => i.get('ui').confirmCRUD('Confermi?', (o: unknown) => (window as any).chiamate.push(o), { id: 7 }));
  await dialogo(page).getByRole('button', { name: 'Conferma' }).click();
  await expect(dialogo(page)).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).chiamate)).toEqual([{ id: 7 }]);

  // senza oggetto la callback non riceve argomenti
  await conInjector(page, (i) => i.get('ui').confirm('Procedo?', (...args: unknown[]) => (window as any).chiamate.push(args.length)));
  await dialogo(page).getByRole('button', { name: 'Conferma' }).click();
  expect(await page.evaluate(() => (window as any).chiamate)).toEqual([{ id: 7 }, 0]);
  expect(errors).toEqual([]);
});

test('ui: la notifica di esito resta cambiando pagina; errori applicativi delle chiamate nella finestra', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/');
  await conInjector(page, (i) => i.get('ui').ok_message('Ordine salvato'));
  await page.evaluate(() => (location.hash = '#/faq'));
  await expect(page.locator('app-faq')).toHaveCount(1);
  // l'esito positivo non e' una finestra: non blocca la pagina e resta visibile dopo il cambio di pagina
  await expect(dialogo(page)).toHaveCount(0);
  await chiudiNotifica(page, 'Ordine salvato');

  // l'interceptor degli errori mostra gli errori applicativi con il servizio ui
  await page.route(/\/api\/rest\/prova-errore$/, (route) =>
    route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ isFromApplication: true, message: 'Dati incompleti' }) }),
  );
  await conInjector(page, (i) => i.get('HttpClient').get('api/rest/prova-errore').subscribe({ error: () => undefined }));
  await expect(dialogo(page)).toContainText('Dati incompleti');
  await expect(dialogo(page)).toHaveCount(1);
});

test('costanti e DateUtils con i nomi di prima', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/');
  const valori = await conInjector(page, (i) => {
    const d = i.get('DateUtils');
    return {
      utente: i.get('COSTANTI').UTENTE_SPECIALE,
      max: i.get('COSTANTI').DEFAULT_VALUE_MAX_ITEM_FOR_PAGE_SIGLA_REST,
      ruoli: i.get('USER_ROLES'),
      sigla: i.get('SIGLA_REST').TERZO_PER_COMPENSO,
      lingue: i.get('LANGUAGES'),
      data: d.convertLocalDateToServer(new Date(2026, 0, 5, 9, 7)),
      dataOra: d.convertLocalDateTimeToServer(new Date(2026, 0, 5, 9, 7)),
      daIso: d.convertLocalDateToServer('2026-03-02'),
      vuota: d.convertLocalDateToServer(null),
      locale: d.convertLocalDateFromServer('05/01/2026').toISOString() === new Date(2026, 0, 5).toISOString(),
      formato: d.dateformat(),
    };
  });
  expect(valori).toEqual({
    utente: 'app.missioni',
    max: 4999,
    ruoli: { all: '*', admin: 'ROLE_ADMIN', user: 'ROLE_USER' },
    sigla: 'ConsTerzoPerCompensoAction.json',
    lingue: { it: 'Italiano', en: 'English' },
    data: '05/01/2026',
    dataOra: '05/01/2026 09:07',
    daIso: '02/03/2026',
    vuota: null,
    locale: true,
    formato: 'dd/MM/yyyy',
  });
});

test('ProxyService: dipendenti della UO con direttore e senza duplicati, in cache; terzo per compenso condiviso', async ({ page }) => {
  await mockBackend(page);
  let richiestePersone = 0;
  let uoRichiesta: string | null = null;
  let richiesteTerzo = 0;
  let terzoUrl: URL | null = null;
  await page.route(/\/api\/rest\/personForUo/, (route) => {
    richiestePersone++;
    uoRichiesta = new URL(route.request().url()).searchParams.get('uo');
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        { uid: 'a.bianchi', nome: 'Anna', cognome: 'Bianchi', codice_fiscale: 'CF1', matricola: '1' },
        { uid: 'a.bianchi2', nome: 'Anna', cognome: 'Bianchi', codice_fiscale: 'CF1', matricola: '1' },
        { uid: 'c.verdi', nome: 'Carlo', cognome: 'Verdi', codice_fiscale: 'CF2', matricola: '2' },
      ]),
    });
  });
  await page.route(/\/api\/rest\/direttore/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ uid: 'd.neri', nome: 'Dario', cognome: 'Neri', codice_fiscale: 'CF3', matricola: '3' }) }),
  );
  await page.route(/\/api\/rest\/terzoPerCompenso/, (route) => {
    richiesteTerzo++;
    terzoUrl = new URL(route.request().url());
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ elements: [] }) });
  });
  await loginAndOpen(page, '/');
  richiesteTerzo = 0;

  const persone = await conInjector(page, (i) =>
    i.get('ProxyService').getPersons('000.123').then((lista: { uid: string }[]) => lista.map((p) => p.uid)),
  );
  // un solo dipendente per codice fiscale; il direttore e' aggiunto in fondo
  expect(persone).toEqual(['a.bianchi', 'c.verdi', 'd.neri']);
  expect(uoRichiesta).toBe('000123');

  // seconda richiesta: dalla cache, come copia modificabile
  const diNuovo = await conInjector(page, (i) =>
    i.get('ProxyService').getPersons('000.123').then((lista: { uid: string }[]) => {
      lista[0].uid = 'modificato';
      return i.get('ProxyService').getPersons('000.123').then((l: { uid: string }[]) => l[0].uid);
    }),
  );
  expect(diNuovo).toBe('a.bianchi');
  expect(richiestePersone).toBe(1);

  // per ogni dipendente si leggono i dati del terzo per compenso (una volta sola grazie alla cache)
  expect(richiesteTerzo).toBe(3);
  richiesteTerzo = 0;
  // terzo per compenso: stessa chiamata per lo stesso codice fiscale e periodo
  const terzo = await conInjector(page, (i) => {
    const p = i.get('ProxyService');
    const oggi = new Date();
    return Promise.all([p.getTerzoPerCompenso('CFX', null, oggi), p.getTerzoPerCompenso('CFX', null, oggi)]).then((r: any[]) => r[0] === r[1]);
  });
  expect(terzo).toBe(true);
  expect(richiesteTerzo).toBe(1);
  const t = terzoUrl as unknown as URL;
  expect(t.searchParams.get('proxyURL')).toBe('ConsTerzoPerCompensoAction.json');
  expect(t.searchParams.get('codice_fiscale')).toBe('CFX');
  expect(t.searchParams.get('dataA')).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
});
