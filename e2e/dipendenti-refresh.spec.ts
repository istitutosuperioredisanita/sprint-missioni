import { expect, Page, test } from '@playwright/test';

import { loginAndOpen, mockBackend, suggerimenti, TEST_ACCOUNT } from './mock-backend';

/** Scelta del dipendente piu' veloce (cache e chiamate in parallelo) e pagina che resta aperta con F5. */

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

interface Richiesta { path: string; t: number; cf?: string; q?: string }

/** Backend delle persone di una UO con risposte lente, per vedere le chiamate in parallelo. */
async function backendPersone(page: Page, ritardoTerzo = 300, ritardoRicerca = 300) {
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
  await page.route(/\/api\/rest\/(personForUo|cercaPersone|direttore|terzoPerCompenso)/, async (route) => {
    const url = new URL(route.request().url());
    const cf = url.searchParams.get('codice_fiscale') ?? undefined;
    const q = url.searchParams.get('q') ?? undefined;
    richieste.push({ path: url.pathname.replace(/.*\/api\/rest\//, ''), t: Date.now() - t0, cf, q });
    await new Promise((r) => setTimeout(r, url.pathname.endsWith('terzoPerCompenso') ? ritardoTerzo : url.pathname.endsWith('cercaPersone') && q !== undefined ? ritardoRicerca : 300));
    const body = url.pathname.endsWith('personForUo')
      ? persone
      : url.pathname.endsWith('cercaPersone')
        ? persone.filter((p) => q !== undefined && `${p.cognome} ${p.nome} ${p.uid}`.toLowerCase().includes(q.toLowerCase()))
      : url.pathname.endsWith('direttore')
        ? { uid: 'dir.uo', nome: 'Giulia', cognome: 'Direttore', matricola: '001', codice_fiscale: 'DRTGLI70E41H501V' }
        : cf === 'STRPLA90D41H501W'
          ? { elements: [{ codice_fiscale: cf, ti_dipendente_altro: 'A', ds_tipo_rapporto: 'Collaborazione', ds_comune_fiscale: 'ROMA' }] }
          : // l'utente collegato e' un terzo SIGLA, come con il server vero (rilettura dell'account dopo il login)
            cf === TEST_ACCOUNT.codice_fiscale
            ? { elements: [{ codice_fiscale: cf, ds_comune_fiscale: 'ROMA' }] }
            : { elements: [] };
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

/**
 * Utente "speciale", abilitato a operare per la UO 000.001, come lo restituisce il server simulato gia' dal login.
 * E' un dipendente completo (struttura, profilo, residenza): l'app rilegge l'account a ogni cambio di pagina e solo
 * cosi' lo ricrea con le UO abilitate, senza riportarlo a utente normale mentre la pagina si apre.
 */
function utenteSpeciale(backend: Awaited<ReturnType<typeof mockBackend>>) {
  backend.state.account = {
    ...backend.state.account, struttura_appartenenza: '000.001', profilo: 'RICERCATORE', matricola: '12345',
    comune_residenza: 'ROMA', codice_uo: '000001', uoForUsersSpecial: [{ codice_uo: '000001' }],
  };
}
/** Apre la pagina indicata con le UO e la persona dell'utente speciale simulate. */

async function apriComeUtenteSpeciale(page: Page, hash: string) {
  await page.evaluate((h) => {
    const injector = (window as any).missioni;
    injector.get('ProxyService').getUos = () => Promise.resolve({ data: { elements: [{ cd_unita_organizzativa: '000.001', ds_unita_organizzativa: 'Ufficio uno' }] } });
    injector.get('ProxyService').getPerson = (uid: string) => Promise.resolve({ login: uid, uid, firstName: 'Anna', lastName: 'Bianchi' });
    const storage = injector.get('sessione');
    storage.storageSet('account', { ...storage.storageGet('account'), codice_uo: '000001', uoForUsersSpecial: [{ codice_uo: '000001' }] });
    location.hash = h;
  }, hash);
}

test('ricerca del dipendente: campo subito disponibile, cerca dalla prima lettera, una sola chiamata per l\'ultimo testo', async ({ page }) => {
  utenteSpeciale(await mockBackend(page));
  const richieste = await backendPersone(page, 50);
  await loginAndOpen(page, '/');
  await apriComeUtenteSpeciale(page, '#/datiPatente');
  const form = page.locator('app-dati-patente');
  const campo = form.getByTestId('persona');

  // scelta la UO il campo c'e' subito (non si aspetta nessun elenco) e il server prepara l'elenco: chiamata senza testo
  await expect(campo).toBeVisible({ timeout: 20000 });
  await expect(form.getByTestId('suggerimento-persona')).toContainText('prime lettere');
  await expect.poll(() => richieste.filter((r) => r.path === 'cercaPersone' && r.q === undefined).length).toBe(1);

  // gia' con una lettera si cerca: cognomi o nomi che iniziano con "b"
  await campo.fill('b');
  await expect(suggerimenti(page)).toHaveText(['Bianchi Anna (123)']);
  expect(richieste.filter((r) => r.q !== undefined).map((r) => r.q)).toEqual(['b']);
  await campo.fill('');
  await expect(suggerimenti(page)).toHaveCount(0);

  // scrivendo di seguito parte una sola ricerca, con il testo finale
  await campo.fill('');
  await campo.pressSequentially('verdi', { delay: 60 });
  await expect(suggerimenti(page)).toHaveText(['Verdi Luca (456)']);
  expect(richieste.filter((r) => r.q !== undefined).map((r) => r.q)).toEqual(['b', 'verdi']);

  // maiuscole e parole in qualsiasi ordine
  await campo.fill('BIANCHI anna');
  await expect(suggerimenti(page)).toHaveText(['Bianchi Anna (123)']);

  // nessun risultato
  await campo.fill('zzz');
  await expect(form.getByTestId('nessun-dipendente')).toContainText('Nessun dipendente trovato');

  // scelta del dipendente
  await campo.fill('bianchi');
  await suggerimenti(page).filter({ hasText: 'Bianchi Anna (123)' }).click();
  await expect(campo).toHaveValue('Bianchi Anna (123)');
  await expect(form.getByTestId('suggerimento-persona')).toHaveCount(0);

  // l'elenco intero della UO non si scarica mai
  expect(richieste.some((r) => r.path === 'personForUo')).toBe(false);
});

test('ordine di missione (Angular): il campo c\'e\' subito, la ricerca mostra l\'indicatore e i dati compaiono dopo la scelta', async ({ page }) => {
  utenteSpeciale(await mockBackend(page));
  await backendPersone(page, 300, 1500);
  await loginAndOpen(page, '/');
  await apriComeUtenteSpeciale(page, '#/ordine-missione');
  const pagina = page.getByTestId('ordine-missione');
  await expect(pagina.getByTestId('persona')).toBeVisible({ timeout: 20000 });
  // finche' non si sceglie il dipendente non compaiono i dati dell'ordine
  await expect(pagina.getByTestId('destinazione')).toHaveCount(0);
  await expect(pagina.getByTestId('caricamento-persone')).toHaveCount(0);
  await pagina.getByTestId('persona').fill('esterna');
  await expect(pagina.getByTestId('caricamento-persone')).toBeVisible();
  await expect(suggerimenti(page)).toHaveText(['Esterna Paola'], { timeout: 15000 });
  await expect(pagina.getByTestId('caricamento-persone')).toHaveCount(0);
});

test('rimborso di missione (Angular): il campo c\'e\' subito, la ricerca mostra l\'indicatore e l\'ordine da rimborsare compare dopo la scelta', async ({ page }) => {
  utenteSpeciale(await mockBackend(page));
  await backendPersone(page, 300, 1500);
  await loginAndOpen(page, '/');
  await apriComeUtenteSpeciale(page, '#/rimborso-missione');
  const pagina = page.getByTestId('rimborso-missione');
  await expect(pagina.getByTestId('persona')).toBeVisible({ timeout: 20000 });
  // finche' non si sceglie il dipendente non compare la scelta dell'ordine da rimborsare
  await expect(pagina.getByTestId('ordine-da-rimborsare')).toHaveCount(0);
  await pagina.getByTestId('persona').fill('esterna');
  await expect(pagina.getByTestId('caricamento-persone')).toBeVisible();
  await expect(suggerimenti(page)).toHaveText(['Esterna Paola'], { timeout: 15000 });
  await expect(pagina.getByTestId('caricamento-persone')).toHaveCount(0);
});
