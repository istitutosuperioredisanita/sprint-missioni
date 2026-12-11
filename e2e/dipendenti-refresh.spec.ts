import { expect, Page, test } from '@playwright/test';

import { loginAndOpen, mockBackend } from './mock-backend';

/** Scelta del dipendente piu' veloce (cache e chiamate in parallelo) e pagina che resta aperta con F5. */

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

interface Richiesta { path: string; t: number; cf?: string }

/** Backend delle persone di una UO con risposte lente, per vedere le chiamate in parallelo. */
async function backendPersone(page: Page, ritardoTerzo = 300) {
  const richieste: Richiesta[] = [];
  const persone = [
    { uid: 'anna.bianchi', nome: 'Anna', cognome: 'Bianchi', matricola: '123', codice_fiscale: 'BNCNNA80A41H501X' },
    { uid: 'luca.verdi', nome: 'Luca', cognome: 'Verdi', matricola: '456', codice_fiscale: 'VRDLCU75B12H501Y' },
    // stesso codice fiscale con due uid: resta uno solo
    { uid: 'luca.verdi2', nome: 'Luca', cognome: 'Verdi', matricola: '456', codice_fiscale: 'VRDLCU75B12H501Y' },
    // cessato da anni: escluso
    { uid: 'mario.cessato', nome: 'Mario', cognome: 'Cessato', matricola: '789', codice_fiscale: 'CSSMRA60C01H501Z', data_cessazione: '2001-01-01' },
    // collaboratore (ti_dipendente_altro 'A'): incluso senza matricola
    { uid: 'paola.esterna', nome: 'Paola', cognome: 'Esterna', codice_fiscale: 'STRPLA90D41H501W' },
  ];
  const t0 = Date.now();
  await page.route(/\/api\/rest\/(personForUo|direttore|terzoPerCompenso)/, async (route) => {
    const url = new URL(route.request().url());
    const cf = url.searchParams.get('codice_fiscale') ?? undefined;
    richieste.push({ path: url.pathname.replace(/.*\/api\/rest\//, ''), t: Date.now() - t0, cf });
    await new Promise((r) => setTimeout(r, url.pathname.endsWith('terzoPerCompenso') ? ritardoTerzo : 300));
    const body = url.pathname.endsWith('personForUo')
      ? persone
      : url.pathname.endsWith('direttore')
        ? { uid: 'dir.uo', nome: 'Giulia', cognome: 'Direttore', matricola: '001', codice_fiscale: 'DRTGLI70E41H501V' }
        : { elements: cf === 'STRPLA90D41H501W' ? [{ codice_fiscale: cf, ti_dipendente_altro: 'A', ds_tipo_rapporto: 'Collaborazione', ds_comune_fiscale: 'ROMA' }] : [] };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  return richieste;
}

const getPersons = (page: Page, uo: string) =>
  page.evaluate(
    (u) =>
      new Promise<{ uid: string; matricola?: string; profilo?: string }[]>((resolve, reject) => {
        const injector = (window as any).missioni;
        injector.get('ProxyService').getPersons(u).then(resolve, reject);
      }),
    uo,
  );

test('dipendenti della UO: stesso risultato di prima, direttore in parallelo e cache', async ({ page }) => {
  await mockBackend(page);
  const richieste = await backendPersone(page);
  await loginAndOpen(page, '/');

  const elenco = await getPersons(page, '000.001');
  expect(elenco.map((p) => p.uid).sort()).toEqual(['anna.bianchi', 'dir.uo', 'luca.verdi', 'paola.esterna']);
  expect(elenco.find((p) => p.uid === 'paola.esterna')).toMatchObject({ matricola: '', profilo: 'Collaborazione' });

  // persone e direttore partono insieme, non uno dopo l'altro
  const persone = richieste.find((r) => r.path === 'personForUo')!;
  const direttore = richieste.find((r) => r.path === 'direttore')!;
  expect(Math.abs(direttore.t - persone.t)).toBeLessThan(200);
  // un controllo SIGLA per codice fiscale (il duplicato non genera una seconda chiamata)
  const terzi = richieste.filter((r) => r.path === 'terzoPerCompenso').map((r) => r.cf);
  expect(terzi.sort()).toEqual(['BNCNNA80A41H501X', 'CSSMRA60C01H501Z', 'DRTGLI70E41H501V', 'STRPLA90D41H501W', 'VRDLCU75B12H501Y']);

  // seconda scelta della stessa UO: nessuna nuova chiamata, risultato identico e indipendente
  const n = richieste.length;
  const t = Date.now();
  const ancora = await getPersons(page, '000.001');
  expect(Date.now() - t).toBeLessThan(250);
  expect(richieste.length).toBe(n);
  expect(ancora).toEqual(elenco);
  await page.evaluate(() => {
    const injector = (window as any).missioni;
    return injector.get('ProxyService').getPersons('000.001').then((l: { nome: string }[]) => (l[0].nome = 'Modificato'));
  });
  expect((await getPersons(page, '000.001'))[0]).toEqual(elenco[0]);

  // un'altra UO usa la cache dei codici fiscali gia' controllati
  await getPersons(page, '000.002');
  expect(richieste.slice(n).filter((r) => r.path === 'terzoPerCompenso')).toHaveLength(0);
});

test('ricerca del dipendente: parole in qualsiasi ordine, senza accenti, al massimo 100 suggerimenti', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/');
  await page.evaluate(() => {
    const injector = (window as any).missioni;
    const proxy = injector.get('ProxyService');
    proxy.getUos = () => Promise.resolve({ data: { elements: [{ cd_unita_organizzativa: '000.001', ds_unita_organizzativa: 'Ufficio grande' }] } });
    const persone = Array.from({ length: 150 }, (_, i) => ({ uid: `u${i}`, nome: `Nome${i}`, cognome: `Cognome${i}`, matricola: String(1000 + i) }));
    persone.push({ uid: 'nicolo', nome: 'Nicolò', cognome: 'Rossi', matricola: '42' });
    // risposta lenta per vedere l'indicatore di caricamento
    proxy.getPersons = () => new Promise((r) => setTimeout(() => r(persone), 600));
    proxy.getPerson = (uid: string) => Promise.resolve({ login: uid, uid, firstName: 'Nicolò', lastName: 'Rossi' });
    const storage = injector.get('sessione');
    storage.storageSet('account', { ...storage.storageGet('account'), codice_uo: '000001', uoForUsersSpecial: [{ codice_uo: '000001' }] });
    location.hash = '#/datiPatente';
  });
  const form = page.locator('app-dati-patente');
  await expect(form.getByTestId('caricamento-persone')).toContainText('Caricamento dei dipendenti della UO');
  await expect(form.getByTestId('caricamento-persone')).toHaveCount(0);

  const campo = form.getByTestId('persona');
  await campo.click();
  await expect(page.getByRole('option')).toHaveCount(101);
  await expect(page.getByTestId('altri-dipendenti')).toContainText('Altri 51 dipendenti');

  await campo.fill('nicolo rossi');
  await expect(page.getByRole('option')).toHaveCount(1);
  await campo.fill('ROSSI nic');
  await expect(page.getByRole('option')).toHaveText(['Rossi Nicolò (42)']);
  await page.getByRole('option').click();
  await expect(campo).toHaveValue('Rossi Nicolò (42)');
});

test('F5 su una pagina: l\'utente resta collegato e sulla stessa pagina', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  // il token e' solo nel cookie HttpOnly (JavaScript non lo vede); in localStorage c'e' solo la scadenza
  expect(await page.evaluate(() => document.cookie)).not.toContain('test-token');
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain('test-token');
  expect((await page.context().cookies()).find((c) => c.name === 'missioni_token')).toMatchObject({ httpOnly: true, sameSite: 'Strict' });

  await page.reload();
  await expect(page.locator('app-elenco-ordini')).toHaveCount(1);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => location.hash)).toBe('#/elenco-ordini-missione');
  expect(await page.evaluate(() => localStorage.getItem('accesso'))).toContain('expires_at');
  await expect(page.locator('nav')).toContainText('Disconnetti');

  // accesso scaduto: si torna al login
  await page.evaluate(() => localStorage.setItem('accesso', JSON.stringify({ expires_at: Date.now() - 1000 })));
  await page.reload();
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('#/login');
});

test('prima scelta della UO: durante il caricamento niente campo dipendenti, compare a elenco completo', async ({ page }) => {
  await mockBackend(page);
  await backendPersone(page, 3000);
  await loginAndOpen(page, '/');
  await page.evaluate(() => {
    const injector = (window as any).missioni;
    injector.get('ProxyService').getUos = () => Promise.resolve({ data: { elements: [{ cd_unita_organizzativa: '000.001', ds_unita_organizzativa: 'Ufficio uno' }] } });
    const storage = injector.get('sessione');
    storage.storageSet('account', { ...storage.storageGet('account'), codice_uo: '000001', uoForUsersSpecial: [{ codice_uo: '000001' }] });
    location.hash = '#/datiPatente';
  });
  const form = page.locator('app-dati-patente');
  // finche' i dipendenti si caricano: solo l'indicatore, nessun campo di ricerca
  await expect(form.getByTestId('caricamento-persone')).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(form.getByTestId('caricamento-persone')).toBeVisible();
  await expect(form.getByTestId('persona')).toHaveCount(0);

  // a elenco completo (collaboratore compreso) compare il campo
  await expect(form.getByTestId('persona')).toBeVisible({ timeout: 15000 });
  await expect(form.getByTestId('caricamento-persone')).toHaveCount(0);
  await form.getByTestId('persona').fill('esterna');
  await expect(page.getByRole('option')).toHaveText(['Esterna Paola']);
});

test('ordine di missione (Angular): durante il caricamento niente campo dipendenti, compare a elenco completo', async ({ page }) => {
  await mockBackend(page);
  await backendPersone(page, 3000);
  await loginAndOpen(page, '/');
  await page.evaluate(() => {
    const injector = (window as any).missioni;
    injector.get('ProxyService').getUos = () => Promise.resolve({ data: { elements: [{ cd_unita_organizzativa: '000.001', ds_unita_organizzativa: 'Ufficio uno' }] } });
    const storage = injector.get('sessione');
    storage.storageSet('account', { ...storage.storageGet('account'), codice_uo: '000001', uoForUsersSpecial: [{ codice_uo: '000001' }] });
    location.hash = '#/ordine-missione';
  });
  const pagina = page.getByTestId('ordine-missione');
  await expect(pagina.getByTestId('caricamento-persone')).toBeVisible();
  await expect(pagina.getByTestId('persona')).toHaveCount(0);
  // finche' non si sceglie il dipendente non compaiono i dati dell'ordine
  await expect(pagina.getByTestId('destinazione')).toHaveCount(0);
  await expect(pagina.getByTestId('persona')).toBeVisible({ timeout: 15000 });
  await expect(pagina.getByTestId('caricamento-persone')).toHaveCount(0);
});

test('rimborso di missione (Angular): durante il caricamento niente campo dipendenti, compare a elenco completo', async ({ page }) => {
  await mockBackend(page);
  await backendPersone(page, 3000);
  await loginAndOpen(page, '/');
  await page.evaluate(() => {
    const injector = (window as any).missioni;
    injector.get('ProxyService').getUos = () => Promise.resolve({ data: { elements: [{ cd_unita_organizzativa: '000.001', ds_unita_organizzativa: 'Ufficio uno' }] } });
    const storage = injector.get('sessione');
    storage.storageSet('account', { ...storage.storageGet('account'), codice_uo: '000001', uoForUsersSpecial: [{ codice_uo: '000001' }] });
    location.hash = '#/rimborso-missione';
  });
  const pagina = page.getByTestId('rimborso-missione');
  await expect(pagina.getByTestId('caricamento-persone')).toBeVisible();
  await expect(pagina.getByTestId('persona')).toHaveCount(0);
  // finche' non si sceglie il dipendente non compare la scelta dell'ordine da rimborsare
  await expect(pagina.getByTestId('ordine-da-rimborsare')).toHaveCount(0);
  await expect(pagina.getByTestId('persona')).toBeVisible({ timeout: 15000 });
  await expect(pagina.getByTestId('caricamento-persone')).toHaveCount(0);
});
