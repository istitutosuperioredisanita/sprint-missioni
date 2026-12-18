import { expect, Page, test } from '@playwright/test';

import { chiudiNotifica, loginAndOpen, mockBackend, TEST_ACCOUNT, TEST_ORDINI, TEST_RIMBORSI, scegli } from './mock-backend';

/** Annullamento di ordini e rimborsi e pagina di configurazione. */

function collectErrors(page: Page) {
  const errors: string[] = [];
  const ignored = [/apps\.cnr\.it/, /Failed to load resource/];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !ignored.some((re) => re.test(msg.text()))) errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

const modal = (page: Page) => page.locator('cdk-dialog-container').last();

async function confermaModale(page: Page, testo: RegExp | string) {
  await expect(modal(page)).toContainText(testo);
  await modal(page).getByRole('button', { name: 'Conferma' }).click();
}

async function chiudiModale(page: Page, testo: RegExp | string) {
  await expect(modal(page)).toContainText(testo);
  await modal(page).getByTestId('chiudi-messaggio').click();
  await expect(page.locator('cdk-dialog-container')).toHaveCount(0);
}

const hash = (page: Page) => page.evaluate(() => location.hash);

/**
 * Entra come utente speciale: il login simulato non riempie uoForUsersSpecial (lo calcola il ramo SIPER
 * di AuthService), quindi lo si imposta nella sessione prima di aprire la pagina.
 */
async function apriComeSpeciale(page: Page, route: string, uoForUsersSpecial: Record<string, string>[]) {
  await loginAndOpen(page, '/');
  await page.evaluate(
    ([r, uos]) => {
      const injector = (window as any).missioni;
      const storage = injector.get('sessione');
      // l'account viene ricreato a ogni verifica del login: si mantiene la UO speciale
      const session = injector.get('Session');
      const create = session.create;
      session.create = function (...args: unknown[]) {
        create.apply(this, args);
        this.uoForUsersSpecial = uos;
      };
      session.uoForUsersSpecial = uos;
      storage.storageSet('account', { ...storage.storageGet('account'), uoForUsersSpecial: uos });
      location.hash = `#${r}`;
    },
    [route, uoForUsersSpecial] as const,
  );
}

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

test('annullamento ordine: scelta dell\'ordine, riepilogo, bozza e invio alla validazione', async ({ page }) => {
  const errors = collectErrors(page);
  const ordine = { ...TEST_ORDINI[1], tipoMissione: 'E', trattamento: 'R', nazione: 'BELGIO', cdsSpesa: '000', uoSpesa: '000.000', gae: 'PTA001', voce: '13001', cup: 'B12C0000' };
  const calls = await mockBackend(page, {
    ordini: [ordine],
    anticipo: { id: 9, modpag: 'BONIFICO', iban: 'IT60X0542811101000000123456', anticipoRicevuto: 'S', anticipoImporto: 450.5 },
  });
  await loginAndOpen(page, '/annullamento-ordine-missione');
  const pagina = page.locator('app-annullamento-ordine');

  await expect(pagina.getByRole('heading', { name: 'Informazioni anagrafiche' })).toBeVisible();
  await scegli(pagina.getByTestId('ordine'), /2026\/7 — Bruxelles/);

  // dati in sola lettura: missione, dati finanziari, mandato dell'anticipo
  await expect(pagina.getByTestId('riepilogo-dati')).toContainText('Estera');
  await expect(pagina.getByTestId('riepilogo-dati')).toContainText('BELGIO');
  await expect(pagina.getByTestId('riepilogo-dati')).toContainText('28/10/2026 07:30');
  await expect(pagina.getByTestId('riepilogo-finanziari')).toContainText('PTA001');
  await expect(pagina.getByTestId('riepilogo-mandato')).toContainText('450,50 €');
  await expect(pagina.getByTestId('conferma')).toHaveCount(0);

  await pagina.getByTestId('motivo').fill('Riunione rinviata a data da destinarsi');
  await pagina.getByTestId('consenti-rimborso').locator('input').check();
  await pagina.getByTestId('salva').click();
  await chiudiNotifica(page, 'Annullamento Ordine di Missione salvato in bozza con successo');

  const post = calls.state.bodies.find((b) => b.method === 'POST' && b.path.endsWith('/annullamentoOrdineMissione'))!;
  expect(post.body).toMatchObject({
    idOrdineMissione: ordine.id,
    uid: TEST_ACCOUNT.login,
    motivoAnnullamento: 'Riunione rinviata a data da destinarsi',
    consentiRimborso: 'S',
    dataInserimento: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
  });

  // la pagina passa all'annullamento salvato
  await expect.poll(() => hash(page)).toBe('#/annullamento-ordine-missione/501');
  // stessa intestazione di ordini e rimborsi: numero, chip dello stato e percorso con il passo corrente
  const intestazione = pagina.locator('app-intestazione-documento');
  await expect(intestazione).toContainText('2026/3');
  await expect(intestazione.getByTestId('chip-stato')).toContainText('Inserito');
  await expect(intestazione.locator('.percorso__passo')).toHaveText([/1\s*Inserito/, /2\s*Confermato/, /3\s*Alla firma/, /4\s*Approvato/]);
  await expect(intestazione.locator('.percorso__passo--corrente')).toContainText('Inserito');
  await expect(pagina.getByTestId('motivo')).toHaveValue('Riunione rinviata a data da destinarsi');
  await expect(pagina.getByTestId('stampa')).toHaveAttribute('href', /printAnnullamentoMissione\?idMissione=501$/);

  await pagina.getByTestId('conferma').click();
  await confermaModale(page, /Si sta per confermare l'Annullamento dell'Ordine di Missione Numero: 7 del 15\/10\/2026/);
  await chiudiNotifica(page, "Annullamento Ordine di Missione confermato e inviato all'approvazione.");
  const put = [...calls.state.urls].reverse().find((u) => u.pathname.endsWith('/annullamentoOrdineMissione'))!;
  expect(put.searchParams.get('confirm')).toBe('true');
  expect(put.searchParams.get('daValidazione')).toBe('N');
  await expect.poll(() => hash(page)).toBe('#/');
  expect(errors).toEqual([]);
});

test('annullamento ordine: chi valida la UO lo respinge al mittente', async ({ page }) => {
  const calls = await mockBackend(page, {
    annullamenti: {
      'ordine-77': {
        id: 77, anno: 2026, numero: 5, uid: TEST_ACCOUNT.login, stato: 'CON', decodeStato: 'Confermato', statoFlusso: 'INS',
        motivoAnnullamento: 'Evento annullato', ordineMissione: { ...TEST_ORDINI[0], uoSpesa: '000.000' },
      },
    },
  });
  await apriComeSpeciale(page, '/annullamento-ordine-missione/77/S', [{ codice_uo: '000000', ordine_da_validare: 'S' }]);
  const pagina = page.locator('app-annullamento-ordine');

  await expect(pagina.locator('app-intestazione-documento').getByTestId('chip-stato')).toContainText('Confermato');
  await expect(pagina.locator('app-intestazione-documento .percorso__passo--corrente')).toContainText('Confermato');
  await expect(pagina.getByTestId('motivo')).toHaveValue('Evento annullato');
  await expect(pagina.locator('app-utente-lavoro')).toHaveCount(0);
  await expect(pagina.getByTestId('salva')).toHaveCount(0);
  await expect(pagina.getByTestId('elimina')).toHaveCount(0);
  await expect(pagina.getByTestId('valida')).toBeVisible();

  await pagina.getByTestId('respingi').click();
  await chiudiNotifica(page, 'Annullamento Ordine di Missione respinto al mittente.');
  const put = [...calls.state.urls].reverse().find((u) => u.pathname.endsWith('/annullamentoOrdineMissione'))!;
  expect(put.searchParams.get('confirm')).toBe('false');
  expect(put.searchParams.get('daValidazione')).toBe('R');
});

test('annullamento ordine: eliminazione della bozza', async ({ page }) => {
  const calls = await mockBackend(page, {
    annullamenti: { 'ordine-78': { id: 78, anno: 2026, numero: 6, uid: TEST_ACCOUNT.login, stato: 'INS', decodeStato: 'Inserito', ordineMissione: TEST_ORDINI[0] } },
  });
  await loginAndOpen(page, '/annullamento-ordine-missione/78');
  await page.locator('app-annullamento-ordine').getByTestId('elimina').click();
  await confermaModale(page, /Confermi l'eliminazione dell'Annullamento Ordine di Missione Numero: 12/);
  await expect.poll(() => hash(page)).toBe('#/');
  expect(calls).toContain('DELETE /api/rest/annullamentoOrdineMissione/78');
});

test('annullamento ordine: senza ordini annullabili mostra il messaggio', async ({ page }) => {
  await mockBackend(page, { ordini: [] });
  await loginAndOpen(page, '/annullamento-ordine-missione');
  await expect(page.locator('app-annullamento-ordine').getByTestId('nessun-ordine')).toBeVisible();
});

test('annullamento rimborso: bozza con i dati di pagamento e allegati', async ({ page }) => {
  const errors = collectErrors(page);
  const rimborso = { ...TEST_RIMBORSI[0], modpag: 'BONIFICO', iban: 'IT60X0542811101000000123456', tipoPagamento: 'B', pgBanca: 3, cdTerzoSigla: 1234 };
  const calls = await mockBackend(page, { rimborsi: [rimborso] });
  await loginAndOpen(page, '/annullamento-rimborso-missione');
  const pagina = page.locator('app-annullamento-rimborso');

  await scegli(pagina.getByTestId('rimborso'), /2026\/4 — Bruxelles/);
  await expect(pagina.getByTestId('riepilogo-mandato')).toContainText('IT60X0542811101000000123456');
  await pagina.getByTestId('motivo').fill('Rimborso duplicato');
  await pagina.getByTestId('salva').click();
  await chiudiNotifica(page, 'Annullamento Rimborso Missione salvato in bozza con successo');

  const post = calls.state.bodies.find((b) => b.method === 'POST' && b.path.endsWith('/annullamentoRimborsoMissione'))!;
  expect(post.body).toMatchObject({ idRimborsoMissione: rimborso.id, modpag: 'BONIFICO', pgBanca: 3, cdTerzoSigla: 1234, motivoAnnullamento: 'Rimborso duplicato' });

  await expect.poll(() => hash(page)).toBe('#/annullamento-rimborso-missione/501');
  // l'utente normale non conferma: lo fa chi valida la UO
  await expect(pagina.getByTestId('conferma')).toHaveCount(0);
  await pagina.getByTestId('upload').setInputFiles({ name: 'giustificativo.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  await expect(pagina.getByTestId('allegati')).toContainText('giustificativo.pdf');
  const upload = [...calls.state.urls].reverse().find((u) => u.pathname.endsWith('/uploadAllegati'))!;
  expect(upload.searchParams.get('idAnnullamentoRimborsoMissione')).toBe('501');
  expect(errors).toEqual([]);
});

test('annullamento rimborso: l\'utente speciale conferma e il rimborso viene annullato', async ({ page }) => {
  const calls = await mockBackend(page, {
    annullamenti: { 'rimborso-90': { id: 90, anno: 2026, numero: 2, uid: TEST_ACCOUNT.login, stato: 'INS', decodeStato: 'Inserito', rimborsoMissione: TEST_RIMBORSI[0] } },
  });
  await apriComeSpeciale(page, '/annullamento-rimborso-missione/90', [{ codice_uo: '000000' }]);
  const pagina = page.locator('app-annullamento-rimborso');
  await pagina.getByTestId('conferma').click();
  await confermaModale(page, /L'operazione cancellerà anche la missione in SIGLA/);
  await chiudiNotifica(page, 'Rimborso Missione annullato.');
  await expect.poll(() => hash(page)).toBe('#/');
  expect(calls).toContain('PUT /api/rest/annullamentoRimborsoMissione');
});

test('configurazione: le operazioni chiamano il backend e mostrano l\'esito', async ({ page }) => {
  const calls = await mockBackend(page, { account: { ...TEST_ACCOUNT, roles: ['ROLE_USER', 'ROLE_ADMIN'] } });
  await loginAndOpen(page, '/config');
  const config = page.locator('app-config');
  await config.getByTestId('refreshCache').click();
  await expect(config.getByTestId('esito')).toContainText('Aggiornamento Effettuato!');
  expect(calls).toContain('GET /api/rest/config/refreshCache');

  // "Messaggio da Mettere in Home" una volta sola: il titolo della sezione fa da etichetta del campo
  await expect(config.getByText('Messaggio da Mettere in Home')).toHaveCount(1);
  await expect(config.getByRole('textbox', { name: 'Messaggio da Mettere in Home' })).toBeVisible();
  await config.getByTestId('messaggio').fill('Manutenzione sabato mattina');
  await config.getByTestId('invia-messaggio').click();
  // indirizzo senza barra finale (con Spring Boot 3 'config/message/' risponde 404), esito e messaggio in home
  await expect.poll(() => calls.includes('POST /api/rest/config/message')).toBe(true);
  await expect(config.getByTestId('esito')).toContainText('Aggiornamento Effettuato!');
  expect(calls.state.bodies.find((b) => b.method === 'POST' && b.path.endsWith('/api/rest/config/message'))?.body).toBe('Manutenzione sabato mattina');
  await page.evaluate(() => (location.hash = '#/'));
  await expect(page.getByTestId('home-messaggio')).toContainText('Manutenzione sabato mattina');
});

test('"Chiudi" negli annullamenti torna alla schermata subito precedente', async ({ page }) => {
  await mockBackend(page, { ordini: [{ ...TEST_ORDINI[1] }], rimborsi: [{ ...TEST_RIMBORSI[0] }] });
  await loginAndOpen(page, '/elenco-ordini-missione');
  await page.evaluate(() => (location.hash = '#/annullamento-ordine-missione'));
  const ordine = page.locator('app-annullamento-ordine');
  await scegli(ordine.getByTestId('ordine'), /2026\/7 — Bruxelles/);
  await ordine.getByTestId('chiudi').click();
  // l'ordine scelto e' una modifica non salvata: si conferma l'uscita
  await modal(page).getByRole('button', { name: 'Esci senza salvare' }).click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/elenco-ordini-missione');

  await page.evaluate(() => (location.hash = '#/faq'));
  await page.evaluate(() => (location.hash = '#/annullamento-rimborso-missione'));
  const rimborso = page.locator('app-annullamento-rimborso');
  await scegli(rimborso.getByTestId('rimborso'), /2026\/4 — Bruxelles/);
  await rimborso.getByTestId('chiudi').click();
  await modal(page).getByRole('button', { name: 'Esci senza salvare' }).click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/faq');
});

test('annullamento ordine confermato: per chi non valida la UO motivo e "consenti rimborso" non si modificano', async ({ page }) => {
  await mockBackend(page, {
    annullamenti: {
      'ordine-79': {
        id: 79, anno: 2026, numero: 7, uid: TEST_ACCOUNT.login, stato: 'CON', decodeStato: 'Confermato', statoFlusso: 'INV',
        motivoAnnullamento: 'Trasferta sospesa', consentiRimborso: 'S', ordineMissione: TEST_ORDINI[0],
      },
    },
  });
  await loginAndOpen(page, '/annullamento-ordine-missione/79');
  const pagina = page.locator('app-annullamento-ordine');
  await expect(pagina.getByTestId('motivo')).toHaveValue('Trasferta sospesa');
  await expect(pagina.getByTestId('motivo')).toBeDisabled();
  await expect(pagina.getByTestId('consenti-rimborso').locator('input')).toBeChecked();
  await expect(pagina.getByTestId('consenti-rimborso').locator('input')).toBeDisabled();
});

test('annullamenti: motivo e allegati modificati chiedono conferma con "Chiudi", dopo il salvataggio no', async ({ page }) => {
  await mockBackend(page, {
    annullamenti: {
      'ordine-78': { id: 78, anno: 2026, numero: 6, uid: TEST_ACCOUNT.login, stato: 'INS', decodeStato: 'Inserito', motivoAnnullamento: 'Trasferta sospesa', ordineMissione: TEST_ORDINI[0] },
      'rimborso-90': { id: 90, anno: 2026, numero: 2, uid: TEST_ACCOUNT.login, stato: 'INS', decodeStato: 'Inserito', rimborsoMissione: TEST_RIMBORSI[0] },
    },
  });
  await loginAndOpen(page, '/annullamento-ordine-missione/78');
  const ordine = page.locator('app-annullamento-ordine');
  await expect(ordine.getByTestId('motivo')).toHaveValue('Trasferta sospesa');

  // senza modifiche si esce senza domande
  await page.evaluate(() => (location.hash = '#/faq'));
  await expect.poll(() => hash(page)).toBe('#/faq');
  await page.goBack();
  await expect(ordine.getByTestId('motivo')).toHaveValue('Trasferta sospesa');

  // motivo modificato: "Resta sulla pagina" tiene il testo scritto
  await ordine.getByTestId('motivo').fill('Trasferta rinviata');
  await ordine.getByTestId('chiudi').click();
  await expect(modal(page)).toContainText('modifiche');
  await modal(page).getByRole('button', { name: 'Resta sulla pagina' }).click();
  await expect.poll(() => hash(page)).toBe('#/annullamento-ordine-missione/78');
  await expect(ordine.getByTestId('motivo')).toHaveValue('Trasferta rinviata');

  // dopo il salvataggio si esce senza domande
  await ordine.getByTestId('salva').click();
  await chiudiNotifica(page, 'Annullamento Ordine di Missione modificato in bozza con successo');
  await ordine.getByTestId('chiudi').click();
  await expect.poll(() => hash(page)).not.toContain('annullamento-ordine');
  await expect(page.locator('cdk-dialog-container')).toHaveCount(0);

  // allegato caricato: anche questo chiede conferma uscendo
  await page.evaluate(() => (location.hash = '#/annullamento-rimborso-missione/90'));
  const rimborso = page.locator('app-annullamento-rimborso');
  await rimborso.getByTestId('upload').setInputFiles({ name: 'giustificativo.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  await expect(rimborso.getByTestId('allegati')).toContainText('giustificativo.pdf');
  await rimborso.getByTestId('chiudi').click();
  await modal(page).getByRole('button', { name: 'Esci senza salvare' }).click();
  await expect.poll(() => hash(page)).not.toContain('annullamento-rimborso');
});

test('"Resta sulla pagina" dopo "Chiudi" non perde la pagina precedente; indietro del browser e menu escono senza domande', async ({ page }) => {
  await mockBackend(page, {
    annullamenti: { 'ordine-78': { id: 78, anno: 2026, numero: 6, uid: TEST_ACCOUNT.login, stato: 'INS', decodeStato: 'Inserito', motivoAnnullamento: 'Trasferta sospesa', ordineMissione: TEST_ORDINI[0] } },
  });
  // cronologia: login -> faq -> elenco -> annullamento
  await loginAndOpen(page, '/faq');
  await page.evaluate(() => (location.hash = '#/elenco-ordini-missione'));
  await expect.poll(() => hash(page)).toBe('#/elenco-ordini-missione');
  await page.evaluate(() => (location.hash = '#/annullamento-ordine-missione/78'));
  const pagina = page.locator('app-annullamento-ordine');
  await pagina.getByTestId('motivo').fill('Trasferta rinviata');
  // dopo "Resta sulla pagina" l'app rimette la cronologia com'era e torna sulla voce di questa pagina (history.forward,
  // asincrono): prima di un nuovo "indietro" si aspetta di essere di nuovo su quella voce
  const voce = await page.evaluate(() => (history.state as Record<string, number>).posizioneMissioni);
  const sullaVoceDellaPagina = () =>
    page.waitForFunction((v) => (history.state as Record<string, number> | null)?.posizioneMissioni === v, voce);

  // "Chiudi", "Resta sulla pagina", di nuovo "Chiudi" ed "Esci senza salvare": si torna all'elenco, non due pagine indietro
  await pagina.getByTestId('chiudi').click();
  await modal(page).getByRole('button', { name: 'Resta sulla pagina' }).click();
  await expect.poll(() => hash(page)).toBe('#/annullamento-ordine-missione/78');
  await expect(pagina.getByTestId('motivo')).toHaveValue('Trasferta rinviata');
  await sullaVoceDellaPagina();
  await pagina.getByTestId('chiudi').click();
  await modal(page).getByRole('button', { name: 'Esci senza salvare' }).click();
  await expect.poll(() => hash(page)).toBe('#/elenco-ordini-missione');

  // il tasto indietro del browser e gli altri cambi di pagina non chiedono nulla, anche con modifiche
  await page.goForward();
  await expect(pagina.getByTestId('motivo')).toHaveValue('Trasferta sospesa');
  await pagina.getByTestId('motivo').fill('Trasferta rinviata');
  await page.goBack();
  await expect.poll(() => hash(page)).toBe('#/elenco-ordini-missione');
  await expect(page.locator('cdk-dialog-container')).toHaveCount(0);
  await page.goForward();
  await pagina.getByTestId('motivo').fill('Trasferta rinviata');
  await page.evaluate(() => (location.hash = '#/faq'));
  await expect.poll(() => hash(page)).toBe('#/faq');
  await expect(page.locator('cdk-dialog-container')).toHaveCount(0);
});

test('motivo dell\'annullamento: il titolo della sezione fa da etichetta, senza una seconda scritta', async ({ page }) => {
  await mockBackend(page, {
    annullamenti: { 'ordine-78': { id: 78, anno: 2026, numero: 6, uid: TEST_ACCOUNT.login, stato: 'INS', decodeStato: 'Inserito', motivoAnnullamento: 'Trasferta sospesa', ordineMissione: TEST_ORDINI[0] } },
  });
  await loginAndOpen(page, '/annullamento-ordine-missione/78');
  const pagina = page.locator('app-annullamento-ordine');
  await expect(pagina.getByText('Motivo di Annullamento*', { exact: true })).toHaveCount(1);
  await expect(pagina.getByRole('textbox', { name: 'Motivo di Annullamento*' })).toHaveValue('Trasferta sospesa');
});
