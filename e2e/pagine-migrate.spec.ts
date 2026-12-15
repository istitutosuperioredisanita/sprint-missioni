import { expect, Page, test } from '@playwright/test';

import { chiudiNotifica, loginAndOpen, mockBackend, TEST_ACCOUNT, TEST_AUTO, TEST_MANUALI, suggerimenti, scegli } from './mock-backend';

/** Pagine: manuali, note di rilascio, anagrafiche, errore. */

function collectErrors(page: Page) {
  const errors: string[] = [];
  const ignored = [/apps\.cnr\.it/, /Failed to load resource/];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !ignored.some((re) => re.test(msg.text()))) errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

/** Finestra dei messaggi e delle conferme (UiService, Angular Material). */
const modal = (page: Page) => page.locator('cdk-dialog-container').last();

async function closeModal(page: Page, text: RegExp | string) {
  await expect(modal(page)).toContainText(text);
  await modal(page).getByTestId('chiudi-messaggio').click();
  await expect(page.locator('cdk-dialog-container')).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

test('manuali: elenco con link di download senza token nella URL, senza azioni per l\'utente normale', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page);
  await loginAndOpen(page, '/manual');

  const manual = page.locator('app-manual');
  await expect(manual.getByRole('heading', { name: 'Manuali' })).toBeVisible();
  const link = manual.getByRole('link', { name: TEST_MANUALI[0].nomeFile });
  await expect(link).toHaveAttribute('href', /api\/rest\/public\/getAttachment\?id=man-1$/);
  await expect(manual.getByText('01/10/2026')).toBeVisible();
  await expect(manual.getByRole('button', { name: /Carica manuale/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('manuali: l\'amministratore carica ed elimina', async ({ page }) => {
  const calls = await mockBackend(page, { account: { ...TEST_ACCOUNT, roles: ['ROLE_USER', 'ROLE_ADMIN'] } });
  await loginAndOpen(page, '/manual');
  const manual = page.locator('app-manual');

  await manual.locator('[data-testid="upload"]').setInputFiles({ name: 'nuovo.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  await expect(manual.getByRole('link', { name: 'nuovo.pdf' })).toBeVisible();
  expect(calls).toContain('POST /api/rest/public/manual/upload');

  await manual.getByRole('button', { name: 'Elimina' }).first().click();
  await expect(modal(page)).toContainText(`Confermi l'eliminazione del manuale ${TEST_MANUALI[0].nomeFile}?`);
  await modal(page).getByRole('button', { name: 'Conferma' }).click();
  await expect(manual.getByText('Nessun manuale presente.')).toBeVisible();
  expect(calls).toContain('DELETE /api/rest/manual');
});

test('note di rilascio: markdown reso in HTML', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page);
  await loginAndOpen(page, '/release');
  const release = page.locator('app-release-notes');
  await expect(release.getByRole('heading', { name: 'VERSIONE 5.0.6 del 01/12/2026' })).toBeVisible();
  await expect(release.locator('strong', { hasText: 'Manuali' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('dati patente: validazione, salvataggio con date senza fuso ed eliminazione', async ({ page }) => {
  const errors = collectErrors(page);
  const { state } = await mockBackend(page);
  await loginAndOpen(page, '/datiPatente');
  errors.length = 0;
  const form = page.locator('app-dati-patente');
  await expect(form.getByRole('heading', { name: /Dati Patente di Rossi Mario/ })).toBeVisible();

  // salvataggio con campi vuoti: messaggi di errore, nessuna chiamata
  await form.getByRole('button', { name: 'Salva' }).click();
  await expect(form.getByText('Il numero patente è obbligatorio')).toBeVisible();
  await expect(form.getByText('La data di rilascio patente è obbligatoria.')).toBeVisible();
  expect(state.bodies).toEqual([]);

  await form.locator('[data-testid="numero"]').fill('XX12');
  await form.locator('[data-testid="numero"]').blur();
  await expect(form.getByText(/non è in un formato valido/)).toBeVisible();

  await form.locator('[data-testid="numero"]').fill('mi1234567a');
  await form.locator('[data-testid="dataRilascio"]').fill('2015-03-05');
  await form.locator('[data-testid="dataScadenza"]').fill('2035-03-05');
  await form.locator('[data-testid="ente"]').fill('Motorizzazione di Roma');
  await form.getByRole('button', { name: 'Salva' }).click();
  await chiudiNotifica(page, 'Dati patente salvati.');
  expect(state.bodies.at(-1)).toEqual({
    method: 'POST',
    path: '/api/rest/datiPatente',
    body: { numero: 'MI1234567A', ente: 'Motorizzazione di Roma', dataRilascio: '2015-03-05T00:00:00', dataScadenza: '2035-03-05T00:00:00', uid: 'mario.rossi' },
  });

  // dopo il salvataggio compare "Elimina" (l'id viene riletto dal server)
  await form.getByRole('button', { name: 'Elimina' }).click();
  await modal(page).getByRole('button', { name: 'Conferma' }).click();
  await chiudiNotifica(page, 'Dati patente eliminati.');
  expect(state.bodies.at(-1)).toMatchObject({ method: 'DELETE', path: '/api/rest/datiPatente/11' });
  await expect(form.locator('[data-testid="numero"]')).toHaveValue('');
  expect(errors).toEqual([]);
});

test('dati patente: le date salvate vengono mostrate in gg/mm/aaaa', async ({ page }) => {
  await mockBackend(page, {
    patente: { id: 3, numero: 'RM1234567B', dataRilascio: '2014-02-01T00:00:00', dataScadenza: '2034-02-01T00:00:00', ente: 'MCTC', uid: 'mario.rossi' },
  });
  await loginAndOpen(page, '/datiPatente');
  const form = page.locator('app-dati-patente');
  await expect(form.locator('[data-testid="numero"]')).toHaveValue('RM1234567B');
  await expect(form.locator('[data-testid="dataRilascio"]')).toHaveValue('2014-02-01');
  await expect(form.locator('[data-testid="dataScadenza"]')).toHaveValue('2034-02-01');
});

test('auto propria: senza patente non si possono aggiungere auto', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/autoPropria');
  await closeModal(page, /prima necessario inserire i dati della patente/);
  const auto = page.locator('app-auto-propria');
  await expect(auto.getByRole('cell', { name: TEST_AUTO[0].targa })).toBeVisible();
  await expect(auto.locator('[data-testid="aggiungi"]')).toBeDisabled();
});

test('auto propria: inserimento, targa gia\' registrata, modifica annullata ed eliminazione', async ({ page }) => {
  const errors = collectErrors(page);
  const { state } = await mockBackend(page, {
    patente: { id: 3, numero: 'RM1234567B', uid: 'mario.rossi' },
    targhe: { EF456GH: { marca: 'Opel', modello: 'Corsa', polizzaAssicurativa: 'POL-OPEL' } },
  });
  await loginAndOpen(page, '/autoPropria');
  errors.length = 0;
  const auto = page.locator('app-auto-propria');
  await expect(auto.getByRole('heading', { name: /Auto di Rossi Mario/ })).toBeVisible();

  // nuova auto: targa non valida, poi una targa gia' registrata che blocca marca/modello/polizza
  await auto.locator('[data-testid="aggiungi"]').click();
  const nuova = auto.locator('tr.anagrafica__riga').last();
  await nuova.getByLabel('Targa').fill('AB12');
  await expect(nuova.getByText(/targa/i).last()).toBeVisible();
  await expect(nuova.locator('[data-testid="salva"]')).toBeDisabled();
  await nuova.getByLabel('Targa').fill('ef 456 gh');
  await closeModal(page, /La targa EF456GH appartiene già/);
  await expect(nuova.getByLabel('Marca')).toHaveValue('Opel');
  await expect(nuova.getByLabel('Marca')).toBeDisabled();
  await nuova.locator('[data-testid="salva"]').click();
  await chiudiNotifica(page, 'Auto propria salvata.');
  expect(state.bodies.at(-1)).toMatchObject({ method: 'POST', body: { marca: 'Opel', modello: 'Corsa', uid: 'mario.rossi' } });
  await expect(auto.getByRole('cell', { name: 'Corsa' })).toBeVisible();

  // modifica annullata: i valori tornano quelli di prima
  const panda = auto.locator('tr.anagrafica__riga').first(); // Fiat Panda: in modifica il testo e' nei campi
  await panda.getByRole('button', { name: 'Modifica' }).click();
  await panda.getByLabel('Modello').fill('Tipo');
  await panda.getByRole('button', { name: 'Annulla' }).click();
  await expect(auto.getByRole('cell', { name: 'Panda' })).toBeVisible();

  // errore applicativo del server mostrato in popup (interceptor Angular)
  await panda.getByRole('button', { name: 'Modifica' }).click();
  await panda.getByLabel('Targa').fill('ZZ999ZZ');
  await panda.locator('[data-testid="salva"]').click();
  await closeModal(page, 'La targa indicata risulta già inserita per questo dipendente.');
  await panda.getByRole('button', { name: 'Annulla' }).click();

  await panda.getByRole('button', { name: 'Elimina' }).click();
  await expect(modal(page)).toContainText("Confermi l'eliminazione dell'auto Fiat - Panda?");
  await modal(page).getByRole('button', { name: 'Conferma' }).click();
  await chiudiNotifica(page, 'Auto propria eliminata.');
  await expect(auto.getByRole('cell', { name: 'Panda' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('pagina di errore: utente senza accesso al sistema', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page);
  await loginAndOpen(page, '/');
  await page.evaluate(() => (location.hash = '#/error'));
  const err = page.locator('app-error-page');
  await expect(err.getByText("Sistema non disponibile per l'utente mario.rossi")).toBeVisible();
  await expect(err.getByText('mario.rossi@example.org')).toBeVisible();
  // la pagina di errore cancella il token
  expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
  expect(errors).toEqual([]);
});

test('anagrafiche: l\'utente abilitato per altre UO sceglie UO e dipendente', async ({ page }) => {
  const errors = collectErrors(page);
  const { state } = await mockBackend(page, { patente: { id: 5, numero: 'TO7654321C', uid: 'anna.bianchi' } });
  await loginAndOpen(page, '/');
  // ProxyService chiama SIGLA tramite il proxy: per il test i metodi vengono sostituiti
  await page.evaluate(() => {
    const injector = (window as any).missioni;
    const proxy = injector.get('ProxyService');
    proxy.getUos = () => Promise.resolve({ data: { elements: [
      { cd_unita_organizzativa: '000.001', ds_unita_organizzativa: 'Ufficio uno' },
      { cd_unita_organizzativa: '000.002', ds_unita_organizzativa: 'Ufficio due' },
      { cd_unita_organizzativa: '000.003', ds_unita_organizzativa: 'Non abilitata' },
    ] } });
    // la ricerca sul server: qui un elenco fisso filtrato per testo
    const elenco = [
      { uid: 'anna.bianchi', nome: 'Anna', cognome: 'Bianchi', matricola: '123' },
      { uid: 'luca.verdi', nome: 'Luca', cognome: 'Verdi', matricola: '456' },
    ];
    proxy.precaricaPersone = () => Promise.resolve();
    proxy.cercaPersone = (_uo: string, testo: string) => Promise.resolve(elenco.filter((p) => `${p.cognome} ${p.nome}`.toLowerCase().includes(testo.toLowerCase())));
    proxy.getPerson = (uid: string) => Promise.resolve({ login: uid, uid, firstName: 'Anna', lastName: 'Bianchi' });
    const storage = injector.get('sessione');
    storage.storageSet('account', { ...storage.storageGet('account'), codice_uo: '000001', uoForUsersSpecial: [{ codice_uo: '000001' }, { codice_uo: '000002' }] });
    location.hash = '#/datiPatente';
  });
  const form = page.locator('app-dati-patente');
  // prima della scelta del dipendente il modulo non c'e'
  await expect(form.getByRole('heading')).toHaveCount(0);
  await expect(form.locator('[data-testid="uo"] option:not([disabled])')).toHaveCount(2);
  await scegli(form.locator('[data-testid="uo"]'), /Ufficio due/);
  await form.locator('[data-testid="persona"]').fill('bian');
  await expect(suggerimenti(page)).toHaveCount(1);
  await suggerimenti(page).filter({ hasText: 'Bianchi Anna (123)' }).click();
  await expect(form.getByRole('heading', { name: /Dati Patente di Bianchi Anna/ })).toBeVisible();
  await expect(form.locator('[data-testid="numero"]')).toHaveValue('TO7654321C');
  expect(errors).toEqual([]);
  expect(state.bodies).toEqual([]);
});
