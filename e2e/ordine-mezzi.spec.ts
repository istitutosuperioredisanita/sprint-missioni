import { expect, Page, test } from '@playwright/test';

import { chiudiNotifica, loginAndOpen, mockBackend, TEST_ORDINE, scegli } from './mock-backend';

/** Sottopagine dell'ordine di missione: taxi, auto a noleggio, auto propria, anticipo. */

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

/** Entra dalla home e apre la sottopagina, con il dipendente di lavoro in sessione (come fa l'ordine). */
async function apri(page: Page, route: string) {
  await loginAndOpen(page, '/');
  await page.evaluate((r) => {
    const injector = (window as any).missioni;
    injector.get('sessione').storageSet('accountWork', { ...injector.get('sessione').storageGet('account'), comuneNascita: 'ROMA' });
    location.hash = `#${r}`;
  }, route);
}

const corpo = (calls: { state: { bodies: { method: string; path: string; body: unknown }[] } }, re: RegExp) =>
  [...calls.state.bodies].reverse().find((b) => re.test(b.path))?.body as Record<string, any>;

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

test('taxi: nuova richiesta, salvataggio, spostamenti, allegati e uscita', async ({ page }) => {
  const errors = collectErrors(page);
  const calls = await mockBackend(page);
  await apri(page, '/ordine-missione/taxi/2/N');
  const p = page.locator('app-mezzo-ordine[data-mezzo="taxi"]');

  await expect(p.getByRole('heading', { level: 2 })).toContainText('Richiesta taxi per ordine di missione numero 7 del 15/10/2026');
  await expect(p.locator('app-info-account')).toContainText('Rossi Mario');
  // i campi si abilitano con "Modifica"
  await expect(p.getByTestId('mancanzaAssMezzi').locator('input')).toBeDisabled();
  await expect(p.getByTestId('aggiungi-spostamento')).toBeDisabled();
  await expect(p.getByTestId('allegati')).toHaveCount(0);

  // con l'ordine non modificato "Chiudi" torna indietro
  await p.getByTestId('chiudi').click();
  await expect.poll(() => hash(page)).toBe('#/');
  await page.evaluate(() => (location.hash = '#/ordine-missione/taxi/2/N'));

  await p.getByTestId('modifica').click();
  await p.getByTestId('mancanzaAssMezzi').locator('label').click();
  await p.getByTestId('motiviHandicap').locator('label').click();
  await p.getByTestId('note').fill('Bagaglio voluminoso');
  await p.getByTestId('salva').click();

  const creata = corpo(calls, /ordineMissione\/taxi\/create$/);
  expect(creata.mancanzaAssMezzi).toBe('S');
  expect(creata.motiviHandicap).toBe('S');
  expect(creata.utilizzoAltriMotivi).toBe('Bagaglio voluminoso');
  expect(creata.ordineMissione.id).toBe(TEST_ORDINE.id);
  await expect(p.getByTestId('mancanzaAssMezzi').locator('input')).toBeDisabled();

  // stampa e uscita richiedono almeno uno spostamento
  await p.getByTestId('stampa').click();
  await chiudiModale(page, 'Per stampare il report, inserire almeno uno spostamento');
  await p.getByTestId('chiudi').click();
  await chiudiModale(page, 'Per salvare le modifiche e tornare indietro, inserire almeno uno spostamento');

  await p.getByTestId('aggiungi-spostamento').click();
  await p.getByTestId('nuovo-da').fill('Stazione Termini');
  await p.getByTestId('nuovo-a').fill('Aeroporto Fiumicino');
  await p.getByTestId('salva-spostamento').click();
  await expect(p.getByTestId('spostamenti')).toContainText('Aeroporto Fiumicino');
  const spostamento = corpo(calls, /taxi\/createSpostamento$/);
  expect(spostamento.taxi.id).toBe(900);

  // allegati della richiesta salvata
  await p.getByTestId('upload').setInputFiles({ name: 'ricevuta.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  await expect(p.getByTestId('allegati')).toContainText('ricevuta.pdf');
  expect(calls.state.urls.some((u) => u.pathname.endsWith('/taxi/uploadAllegati') && u.searchParams.get('idTaxi') === '900')).toBe(true);
  await p.getByTestId('elimina-allegato').click();
  await confermaModale(page, "Confermi l'eliminazione del file ricevuta.pdf?");
  // l'eliminazione dell'allegato si conclude con una notifica di esito positivo
  await chiudiNotifica(page, 'Operazione Effettuata');
  await expect(p.getByTestId('allegati')).toContainText('Nessun allegato');
  const del = calls.state.urls.find((u) => u.pathname.endsWith('/api/rest/ordine/deleteAttachment'))!;
  expect(del.searchParams.get('idOrdine')).toBe('2');

  // spostamenti e allegati si salvano subito: "Chiudi" esce senza "Esci senza salvare"
  await p.getByTestId('chiudi').click();
  await expect.poll(() => hash(page)).toBe('#/');
  await expect(p).toHaveCount(0);
  await expect(page.locator('cdk-dialog-container')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('taxi: ordine confermato, niente eliminazione ne\' allegati; modifica ed eliminazione di uno spostamento', async ({ page }) => {
  const errors = collectErrors(page);
  const calls = await mockBackend(page, {
    mezzi: { taxi: { id: 5, mancanzaMezzi: 'S', ordineMissione: { ...TEST_ORDINE, stato: 'CON' } } },
    spostamenti: { taxi: [{ id: 61, percorsoDa: 'Hotel', percorsoA: 'Sede convegno' }] },
    allegatiOrdine: [{ id: 'a-1', nomeFile: 'preventivo.pdf' }],
  });
  await apri(page, '/ordine-missione/taxi/2/N');
  const p = page.locator('app-mezzo-ordine[data-mezzo="taxi"]');

  await expect(p.getByTestId('mancanzaMezzi').locator('input')).toBeChecked();
  await expect(p.getByTestId('allegati')).toContainText('preventivo.pdf');
  await expect(p.getByTestId('elimina-allegato')).toHaveCount(0);
  await expect(p.getByTestId('upload')).toHaveCount(0);
  await expect(p.getByTestId('elimina')).toHaveCount(0);
  await expect(p.getByTestId('stampa')).toBeVisible();

  // "Annulla" sulla riga in modifica scarta le modifiche
  await p.getByTestId('modifica-spostamento').click();
  await p.getByTestId('spostamenti').locator('input').nth(1).fill('Aeroporto');
  await p.getByTestId('spostamenti').locator('button.annulla').click();
  await expect(p.getByTestId('spostamenti')).not.toContainText('Aeroporto');
  await p.getByTestId('modifica-spostamento').click();
  await expect(p.getByTestId('spostamenti').locator('input').nth(1)).not.toHaveValue('Aeroporto');

  await p.getByTestId('spostamenti').locator('input').nth(1).fill('Centro congressi');
  await p.getByTestId('spostamenti').locator('button.ok').click();
  await expect(p.getByTestId('spostamenti')).toContainText('Centro congressi');
  expect(corpo(calls, /taxi\/modifySpostamento$/).percorsoA).toBe('Centro congressi');

  await p.getByTestId('elimina-spostamento').click();
  await confermaModale(page, "Confermi l'eliminazione dello spostamento da  Hotel a Centro congressi?");
  await expect(p.getByTestId('spostamenti')).toContainText('Nessuno spostamento');
  expect(calls).toContain('DELETE /api/rest/ordineMissione/taxi/spostamenti/61');
  expect(errors).toEqual([]);
});

test('auto propria: patente del dipendente, scelta dell\'auto e salvataggio', async ({ page }) => {
  const errors = collectErrors(page);
  const calls = await mockBackend(page, { patente: { id: 11, numero: 'RM1234567X', dataRilascio: '2010-05-04', dataScadenza: '2030-05-04', ente: 'MCTC Roma' } });
  await apri(page, '/ordine-missione/auto-propria/2/N');
  const p = page.locator('app-mezzo-ordine[data-mezzo="autoPropria"]');

  await expect(p.getByTestId('patente')).toContainText('RM1234567X');
  await expect(p.getByTestId('patente')).toContainText('04/05/2030');
  // tutte le spunte si abilitano solo con "Modifica"
  for (const spunta of ['utilizzoMotiviIspettivi', 'utilizzoMotiviSediDisagiate', 'utilizzoMotiviUrgenza', 'utilizzoMotiviTrasporto']) {
    await expect(p.getByTestId(spunta).locator('input')).toBeDisabled();
  }
  // le righe degli spostamenti dell'auto propria si vedono anche prima del salvataggio
  await expect(p.getByTestId('spostamenti')).toContainText('Nessuno spostamento');

  await p.getByTestId('modifica').click();
  for (const spunta of ['utilizzoMotiviIspettivi', 'utilizzoMotiviSediDisagiate', 'utilizzoMotiviUrgenza', 'utilizzoMotiviTrasporto']) {
    await expect(p.getByTestId(spunta).locator('input')).toBeEnabled();
  }
  await p.getByTestId('utilizzoMotiviIspettivi').locator('label').click();
  await scegli(p.getByTestId('scelta-auto'), /AB123CD - Fiat Panda/);
  await p.getByTestId('salva').click();

  const creata = corpo(calls, /ordineMissione\/autoPropria\/create$/);
  expect(creata).toMatchObject({ targa: 'AB123CD', marca: 'Fiat', modello: 'Panda', polizzaAssicurativa: 'POL-1', numeroPatente: 'RM1234567X', entePatente: 'MCTC Roma', utilizzoMotiviIspettivi: 'S' });
  await expect(p.getByTestId('auto')).toContainText('AB123CD');
  // icone delle schede: patente (tessera con foto) e auto propria, come nel menu Anagrafiche
  await expect(p.getByTestId('patente').locator('app-icona use')).toHaveAttribute('href', 'images/icone-missioni.svg#mi-patente');
  await expect(p.getByTestId('auto').locator('app-icona use')).toHaveAttribute('href', 'images/icone-missioni.svg#mi-auto');
  await expect(p.getByTestId('elimina')).toBeVisible();

  await p.getByTestId('elimina').click();
  await confermaModale(page, "Confermi l'eliminazione della richiesta dell'auto propria per l'ordine di missione numero 7 del 15/10/2026?");
  await expect(p.getByTestId('elimina')).toHaveCount(0);
  expect(calls).toContain('DELETE /api/rest/ordineMissione/autoPropria/900');
  expect(errors).toEqual([]);
});

test('auto propria gia\' salvata senza spostamenti: "Chiudi" torna indietro senza errori ne\' domande', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page, {
    patente: { id: 11, numero: 'RM1234567X', dataRilascio: '2010-05-04', dataScadenza: '2030-05-04', ente: 'MCTC Roma' },
    mezzi: { autoPropria: { id: 9, targa: 'AB123CD', marca: 'Fiat', modello: 'Panda', utilizzoAltriMotivi: 'asdasd', ordineMissione: TEST_ORDINE } },
  });
  await apri(page, '/ordine-missione/auto-propria/2/N');
  const p = page.locator('app-mezzo-ordine[data-mezzo="autoPropria"]');
  await expect(p.getByTestId('auto')).toContainText('AB123CD');
  await expect(p.getByTestId('spostamenti')).toContainText('Nessuno spostamento');
  await expect(p.getByTestId('utilizzoMotiviUrgenza').locator('input')).toBeDisabled();

  // "Modifica", spunta messa e tolta: nessun valore cambiato, quindi nessuna modifica
  await p.getByTestId('modifica').click();
  await p.getByTestId('utilizzoMotiviUrgenza').locator('label').click();
  await p.getByTestId('utilizzoMotiviUrgenza').locator('label').click();
  // note cambiate e poi "Annulla": tornano quelle salvate, quindi nessuna modifica
  await p.getByTestId('note').fill('altro testo');
  await p.getByTestId('annulla').click();
  await expect(p.getByTestId('note')).toHaveValue('asdasd');
  await p.getByTestId('chiudi').click();
  await expect.poll(() => hash(page)).toBe('#/');
  await expect(page.locator('cdk-dialog-container')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('auto a noleggio in sola lettura (validazione S): nessuna azione di modifica', async ({ page }) => {
  const errors = collectErrors(page);
  await mockBackend(page, {
    mezzi: { autoNoleggio: { id: 8, esigenzeServizio: 'S', note: 'Sede non servita', ordineMissione: TEST_ORDINE } },
    spostamenti: { autoNoleggio: [{ id: 71, percorsoDa: 'Roma', percorsoA: 'Frascati' }] },
  });
  await apri(page, '/ordine-missione/autoNoleggio/2/S');
  const p = page.locator('app-mezzo-ordine[data-mezzo="autoNoleggio"]');
  await expect(p.getByRole('heading', { level: 2 })).toContainText('Richiesta noleggio auto');
  await expect(p.getByTestId('esigenzeServizio').locator('input')).toBeChecked();
  await expect(p.getByTestId('note')).toHaveValue('Sede non servita');
  await expect(p.getByTestId('spostamenti')).toContainText('Frascati');
  for (const id of ['modifica', 'elimina', 'modifica-spostamento', 'upload']) await expect(p.getByTestId(id)).toHaveCount(0);
  await expect(p.getByTestId('aggiungi-spostamento')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('richiesta anticipo: inserimento, allegato, stampa ed eliminazione', async ({ page }) => {
  const errors = collectErrors(page);
  const calls = await mockBackend(page);
  await apri(page, '/ordine-missione/richiesta-anticipo/2/N');
  const p = page.locator('app-richiesta-anticipo');

  await expect(p.getByRole('heading', { level: 2 })).toContainText('Richiesta anticipo per ordine di missione numero 7 del 15/10/2026');
  await expect(p.getByTestId('salva')).toBeDisabled();
  await p.getByTestId('importo').fill('350.50');
  await p.getByTestId('note').fill('Hotel e trasporti');
  await p.getByTestId('salva').click();
  expect(corpo(calls, /anticipo\/create$/)).toMatchObject({ importo: 350.5, note: 'Hotel e trasporti', ordineMissione: { id: 2 } });

  await expect(p.getByTestId('stampa')).toHaveAttribute('href', /printOrdineMissioneAnticipo\?idMissione=2$/);
  await p.getByTestId('upload').setInputFiles({ name: 'preventivo.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  await expect(p.getByTestId('allegati')).toContainText('ricevuta.pdf');
  // l'allegato si salva subito: non e' una modifica da confermare. L'importo cambiato e non salvato si'
  await p.getByTestId('importo').fill('400');
  await p.getByTestId('chiudi').click();
  await expect(modal(page)).toContainText('Hai fatto delle modifiche');
  await modal(page).getByRole('button', { name: 'Resta sulla pagina' }).click();
  await expect.poll(() => hash(page)).toBe('#/ordine-missione/richiesta-anticipo/2/N');

  // modifica: PUT anticipo/modify
  await p.getByTestId('salva').click();
  await expect.poll(() => corpo(calls, /anticipo\/modify$/)?.importo).toBe(400);

  await p.getByTestId('elimina').click();
  await confermaModale(page, "Confermi l'eliminazione della richiesta di anticipo per l'ordine di missione numero 7 del 15/10/2026?");
  await expect(p.getByTestId('elimina')).toHaveCount(0);
  await expect(p.getByTestId('importo')).toHaveValue('');
  expect(calls).toContain('DELETE /api/rest/ordineMissione/anticipo/77');
  expect(errors).toEqual([]);
});

test('richiesta anticipo con ordine confermato: campi bloccati', async ({ page }) => {
  await mockBackend(page, { anticipo: { id: 70, importo: 120, note: 'Treno', ordineMissione: { ...TEST_ORDINE, stato: 'CON' } } });
  await apri(page, '/ordine-missione/richiesta-anticipo/2/N');
  const p = page.locator('app-richiesta-anticipo');
  await expect(p.getByTestId('importo')).toHaveValue('120');
  await expect(p.getByTestId('importo')).toBeDisabled();
  await expect(p.getByTestId('salva')).toHaveCount(0);
  await expect(p.getByTestId('elimina')).toHaveCount(0);
  await expect(p.getByTestId('upload')).toHaveCount(0);
});
