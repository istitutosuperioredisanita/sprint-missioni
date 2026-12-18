import { expect, Page, test } from '@playwright/test';

import { chiudiNotifica, loginAndOpen, scegli } from './mock-backend';
import { ACCOUNT, backendOrdine, json, ORDINE_INS } from './ordine-mock';

/** Pagina del rimborso di missione (app-rimborso-missione). */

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

/** Ordine definitivo da rimborsare. */
const ORDINE_DEF = { ...ORDINE_INS, stato: 'DEF', statoFlusso: 'APP', utilizzoTaxi: 'N', cup: 'CUP-ORD', presidente: 'N', cdsCompetenza: null, uoCompetenza: null };

/** Rimborso in bozza legato all'ordine. */
const RIMBORSO_INS = {
  id: 31, anno: 2026, numero: 12, dataInserimento: '2026-11-25', stato: 'INS', statoFlusso: 'INS', decodeStato: 'Inserito', uid: 'mario.rossi',
  idOrdineMissione: 2, ordineMissione: ORDINE_DEF, tipoMissione: 'I', trattamento: 'R', destinazione: 'Milano', oggetto: 'Convegno',
  dataInizioMissione: '2026-11-20T08:00:00', dataFineMissione: '2026-11-20T19:00:00', cdsSpesa: '000', uoSpesa: '000.123', cdrSpesa: '000.123.000',
  gae: 'GAE01', voce: '13.010', esercizioOriginaleObbligazione: 2026, pgObbligazione: 55, modpag: 'BI', tipoPagamento: 'B', pgBanca: 3, cdTerzoSigla: 900,
  totaleRimborsoComplessivo: 210.5, rimborso0: 'N', speseTerziRicevute: 'N', anticipoRicevuto: 'N', utilizzoTaxi: 'N', validaAmm: 'S',
};

const INQUADRAMENTO = [{ pg_rif_inquadramento: 52, cd_tipo_rapporto: 'DIP', dt_ini_validita: '2020-01-01', dt_fin_validita: '2030-12-31' }];

interface Opzioni {
  rimborso?: Record<string, unknown> | null;
  anticipo?: Record<string, unknown> | null;
  account?: Record<string, unknown>;
  mandati?: unknown[];
}

/** Backend del rimborso: quello dell'ordine (ricerche SIGLA) piu' terzo, inquadramento, pagamento e REST del rimborso. */
async function backendRimborso(page: Page, o: Opzioni = {}) {
  const { ctx } = await backendOrdine(page, ORDINE_DEF, { rimborso: o.rimborso ?? null, anticipo: o.anticipo ?? null, account: o.account ?? ACCOUNT });
  const rimborsi: { method: string; url: URL; body: any }[] = [];
  await page.route(/\/api\/proxy\/SIGLA\//, (route) => {
    const proxyURL = new URL(route.request().url()).searchParams.get('proxyURL');
    if (proxyURL === 'ConsTerzoAction.json') return json(route, { elements: [{ cd_terzo: 900, cd_anag: 700 }] });
    if (proxyURL === 'ConsInquadramentoAction.json') return json(route, { elements: INQUADRAMENTO });
    if (proxyURL === 'ConsModalitaPagamentoAction.json') return json(route, { elements: [{ cd_modalita_pag: 'BI', ds_modalita_pag: 'Bonifico', ti_pagamento: 'B' }] });
    if (proxyURL === 'ConsBancaAction.json') return json(route, { elements: [{ pg_banca: 3, ds_abicab: 'Banca', numero_conto: '1', codice_iban: 'IT60X0542811101000000123456' }] });
    if (proxyURL === 'ConsRiepilogoSiopeMandatiRestAction.json') return json(route, { elements: o.mandati ?? [] });
    return route.fallback();
  });
  await page.route(/\/api\/rest\/ordiniMissione\/listDaRimborsare(\?.*)?$/, (route) => json(route, [ORDINE_DEF]));
  await page.route(/\/api\/rest\/missioniRespinte\/history(\?.*)?$/, (route) => json(route, []));
  await page.route(/\/api\/rest\/rimborsoMissione(\/\d+)?(\?.*)?$/, (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    const body = method === 'POST' || method === 'PUT' ? route.request().postDataJSON() : null;
    rimborsi.push({ method, url, body });
    if (method === 'POST') return json(route, { ...body, id: 50, anno: 2026, numero: 13, stato: 'INS', statoFlusso: 'INS', decodeStato: 'Inserito' });
    if (method === 'PUT') return json(route, body);
    return route.fulfill({ status: 200, body: '' });
  });
  return { ctx, rimborsi };
}

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

test('nuovo rimborso: scelta dell ordine, dati copiati, pagamento e salvataggio in bozza', async ({ page }) => {
  const errors = collectErrors(page);
  const { rimborsi } = await backendRimborso(page);
  await loginAndOpen(page, '/rimborso-missione');

  const ordine = page.getByTestId('ordine-da-rimborsare');
  await expect(ordine).toBeEnabled();
  await scegli(ordine, /2026 \/ 7 - Dal 20\/11\/2026/);

  await expect(page.getByTestId('destinazione')).toHaveValue('Milano');
  await expect(page.getByTestId('destinazione')).toBeDisabled();
  await expect(page.getByTestId('cup')).toHaveValue('CUP-ORD');
  await expect(page.getByTestId('data-inizio')).toHaveValue('2026-11-20');
  // taxi non richiesto nell'ordine: si puo' indicare nel rimborso
  await expect(page.getByTestId('taxi').locator('input')).toBeEnabled();

  await scegli(page.getByTestId('modpag'), 'Bonifico');
  // una sola banca: proposta in automatico
  await expect(page.getByTestId('banca')).toHaveValue(/IT60X0542811101000000123456/);
  await page.getByTestId('altri-anticipi').fill('20');

  // nessun ordine con anticipo: niente sezione del mandato, niente pulsanti di invio prima del salvataggio
  await expect(page.getByTestId('sezione-mandato')).toHaveCount(0);
  await expect(page.getByTestId('conferma')).toHaveCount(0);
  await page.getByTestId('salva').click();
  await chiudiNotifica(page, 'Rimborso Missione salvata in bozza con successo');
  const post = rimborsi.find((r) => r.method === 'POST')!;
  expect(post.body).toMatchObject({
    idOrdineMissione: 2, uid: 'mario.rossi', destinazione: 'Milano', modpag: 'BI', tipoPagamento: 'B', pgBanca: 3,
    iban: 'IT60X0542811101000000123456', altreSpeseAntImporto: 20, inquadramento: 52, cdTipoRapporto: 'DIP', rimborso0: 'N', cdTerzoSigla: 900,
  });
  expect(post.body.dataInserimento).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
  // testi mai compilati: arrivano al server come non compilati (null), non come stringa vuota
  expect(post.body).toMatchObject({ noteSegreteria: null, noteUtilizzoTaxiNoleggio: null, noteRespingi: null });
  await expect.poll(() => hash(page)).toBe('#/rimborso-missione/50');
  expect(errors).toEqual([]);
});

test('ordine con anticipo: senza mandato definitivo il rimborso non si inserisce, con mandato i dati di pagamento sono quelli dell ordine', async ({ page }) => {
  await backendRimborso(page, { anticipo: { id: 77, statoMandato: 'BOZ' } });
  await loginAndOpen(page, '/rimborso-missione');
  await scegli(page.getByTestId('ordine-da-rimborsare'), /2026 \/ 7/);
  await chiudiModale(page, "il rimborso potrà essere inserito solo dopo che il validatore avrà salvato i dati del mandato sull'ordine");
  await expect(page.getByTestId('sezione-mandato')).toHaveCount(0);
  await expect(page.getByTestId('destinazione')).toHaveValue('');

  await page.unroute(/\/api\/rest\/ordineMissione\/anticipo\/get/);
  await page.route(/\/api\/rest\/ordineMissione\/anticipo\/get/, (route) =>
    json(route, {
      id: 77, statoMandato: 'DEF', modpag: 'BI', tipoPagamento: 'B', pgBanca: 3, iban: 'IT60X0542811101000000123456', anticipoRicevuto: 'S',
      anticipoAnnoMandato: 2026, anticipoNumeroMandato: 12, anticipoImporto: 300,
    }),
  );
  await scegli(page.getByTestId('ordine-da-rimborsare'), /2026 \/ 7/);
  const mandato = page.getByTestId('sezione-mandato');
  await expect(mandato).toBeVisible();
  await expect(page.getByTestId('numero-mandato')).toHaveValue('12');
  await expect(page.getByTestId('importo-mandato')).toHaveValue(/300,00/);
  await expect(page.getByTestId('anticipo-ricevuto').locator('input')).toBeChecked();
  await expect(page.getByTestId('modpag')).toBeDisabled();
  await expect(page.getByTestId('banca')).toBeDisabled();
});

test('rimborso in bozza: dati caricati, dettagli, cronologia, modifica, invio e "Chiudi" in basso a sinistra', async ({ page }) => {
  const errors = collectErrors(page);
  const { rimborsi } = await backendRimborso(page, { rimborso: RIMBORSO_INS });
  await loginAndOpen(page, '/rimborso-missione/31');

  await expect(page.getByTestId('stato-rimborso')).toContainText('2026/12');
  await expect(page.getByTestId('stato-rimborso')).toContainText('25/11/2026');
  await expect(page.getByTestId('ordine-del-rimborso')).toContainText('2026/7');
  await expect(page.getByTestId('ordine-da-rimborsare')).toHaveCount(0);
  await expect(page.getByTestId('totali')).toContainText('210,50');
  await expect(page.getByTestId('banca')).toHaveValue(/IT60X/);
  await expect(page.locator('.sezione [data-testid="chiudi"]')).toHaveCount(0);
  await expect(page.locator('.ordine__piede > :first-child')).toHaveAttribute('data-testid', 'chiudi');

  // cronologia: quando, in parole ("3 giorni fa"), con la data completa nel suggerimento
  const treGiorniFa = new Date(Date.now() - 3 * 86400000);
  const iso = new Date(treGiorniFa.getTime() - treGiorniFa.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
  await page.route(/\/api\/rest\/missioniRespinte\/history/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ dataInserimento: iso, translateStatoFlusso: 'respinto-uo', uidInsert: 'anna.bianchi', motivoRespingi: 'Manca la ricevuta' }]) }),
  );
  await page.getByTestId('cronologia').click();
  const quando = page.getByTestId('finestra-cronologia').getByTestId('cronologia-quando');
  await expect(quando).toHaveText('3 giorni fa');
  await expect(quando).toHaveAttribute('datetime', iso);
  await quando.focus();
  await expect(page.locator('.tooltip[role="tooltip"]')).toContainText(`${String(treGiorniFa.getDate()).padStart(2, '0')}/${String(treGiorniFa.getMonth() + 1).padStart(2, '0')}/${treGiorniFa.getFullYear()}`);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  await page.getByTestId('spese-terzi-ricevute').locator('input').check();
  await page.getByTestId('salva').click();
  await chiudiNotifica(page, 'Rimborso Missione modificata in bozza con successo');
  const put = rimborsi.find((r) => r.method === 'PUT')!;
  expect(put.url.search).toBe('');
  expect(put.body).toMatchObject({ id: 31, speseTerziRicevute: 'S', inquadramento: 52 });

  await page.getByTestId('dettagli-spesa').click();
  await expect.poll(() => hash(page)).toBe('#/rimborso-missione/rimborso-missione-dettagli/31/N/2026-11-20T08:00:00/2026-11-20T19:00:00');
  await page.goBack();

  await page.getByTestId('conferma').click();
  await confermaModale(page, 'Si sta per confermare il Rimborso Missione Numero: 12 del 25/11/2026');
  await chiudiNotifica(page, "Rimborso Missione confermato e inviato all'approvazione.");
  const conferma = rimborsi.filter((r) => r.method === 'PUT').at(-1)!;
  expect(Object.fromEntries(conferma.url.searchParams)).toEqual({ confirm: 'true', daValidazione: 'N' });
  await expect.poll(() => hash(page)).toBe('#/');
  expect(errors).toEqual([]);
});

test('eliminazione del rimborso in bozza', async ({ page }) => {
  const { rimborsi } = await backendRimborso(page, { rimborso: RIMBORSO_INS });
  await loginAndOpen(page, '/rimborso-missione/31');
  await page.getByTestId('elimina').click();
  await confermaModale(page, "Confermi l'eliminazione del Rimborso Missione Numero: 12 del 25/11/2026?");
  await expect.poll(() => rimborsi.some((r) => r.method === 'DELETE' && r.url.pathname.endsWith('/api/rest/rimborsoMissione/31'))).toBe(true);
  await expect.poll(() => hash(page)).toBe('#/');
});

test('validatore: rimborso confermato, invio alla firma e ritorno al mittente', async ({ page }) => {
  const validatore = { ...ACCOUNT, uoForUsersSpecial: [{ codice_uo: '000123', ordine_da_validare: 'S' }] };
  const { rimborsi } = await backendRimborso(page, { rimborso: { ...RIMBORSO_INS, stato: 'CON', statoFlusso: 'INS', decodeStato: 'Confermato' }, account: validatore });
  await loginAndOpen(page, '/rimborso-missione/31/S');
  await expect(page.getByTestId('note-segreteria')).toBeVisible();
  await expect(page.getByTestId('conferma')).toHaveCount(0);
  await expect(page.getByTestId('elimina')).toHaveCount(0);
  await page.getByTestId('note-respingi').fill('Manca la ricevuta');
  await page.getByTestId('ritorna-mittente').click();
  await chiudiNotifica(page, 'Rimborso Missione respinto al mittente.');
  const respinto = rimborsi.filter((r) => r.method === 'PUT').at(-1)!;
  expect(Object.fromEntries(respinto.url.searchParams)).toEqual({ confirm: 'false', daValidazione: 'R' });
  expect(respinto.body).toMatchObject({ noteRespingi: 'Manca la ricevuta', daValidazione: 'S' });
});

test('rimborso definitivo: sola lettura, stato del pagamento, stampa e scarica', async ({ page }) => {
  await backendRimborso(page, {
    rimborso: { ...RIMBORSO_INS, stato: 'DEF', statoFlusso: 'APP', decodeStato: 'Definitivo', cdCdsSigla: '000', idSigla: 991, decodeStatoInvioSigla: 'Inviato' },
    mandati: [{ pg_mandato: 4321, dt_pagamento: '2026-12-01T00:00:00' }],
  });
  await loginAndOpen(page, '/rimborso-missione/31');
  await expect(page.getByTestId('stato-pagamento')).toContainText('Mandato 4321 pagato il 01/12/2026');
  await expect(page.getByTestId('stato-rimborso')).toContainText('991');
  await expect(page.getByTestId('salva')).toHaveCount(0);
  await expect(page.getByTestId('modpag')).toBeDisabled();
  await expect(page.getByTestId('altri-anticipi')).toBeDisabled();
  // dati contabili in sola lettura, GAE compresa
  for (const campo of ['uo-spesa', 'cdr-spesa', 'gae', 'voce']) await expect(page.getByTestId(campo)).toBeDisabled();
  await expect(page.getByTestId('stampa')).toHaveAttribute('href', /printRimborsoMissione\?idMissione=31$/);
  await expect(page.getByTestId('scarica')).toHaveAttribute('href', /zipDocumentiRimborsoMissione\?idMissione=31$/);
  // rimborso chiuso: i dettagli si aprono in sola consultazione
  await page.getByTestId('dettagli-spesa').click();
  await expect.poll(() => hash(page)).toMatch(/^#\/rimborso-missione\/rimborso-missione-dettagli\/31\/D\//);
});

test('rimborso definitivo aperto dal validatore: la GAE non si cambia', async ({ page }) => {
  const validatore = { ...ACCOUNT, uoForUsersSpecial: [{ codice_uo: '000123', ordine_da_validare: 'S' }] };
  await backendRimborso(page, { rimborso: { ...RIMBORSO_INS, stato: 'DEF', statoFlusso: 'APP', decodeStato: 'Definitivo' }, account: validatore });
  await loginAndOpen(page, '/rimborso-missione/31/S');
  await expect(page.getByTestId('gae')).toHaveValue(/GAE01/);
  await expect(page.getByTestId('gae')).toBeDisabled();
  await expect(page.getByTestId('voce')).toBeDisabled();
});

test('rimborso annullato dopo l\'approvazione: un solo stato, nessuna chiave di traduzione a vista', async ({ page }) => {
  await backendRimborso(page, {
    rimborso: { ...RIMBORSO_INS, stato: 'ANA', statoFlusso: 'ANA', decodeStato: "Annullato dopo l'approvazione" },
  });
  await loginAndOpen(page, '/rimborso-missione/31');
  const intestazione = page.getByTestId('stato-rimborso');
  await expect(intestazione.getByTestId('chip-stato')).toHaveText(/Annullato dopo l'approvazione/);
  await expect(intestazione.getByTestId('chip-flusso')).toHaveCount(0);
  await expect(intestazione).not.toContainText('missione.form');
  await expect(page.getByTestId('gae')).toBeDisabled();
});

test('rimborso con trattamento alternativo: date di frontiera proposte da quelle della missione', async ({ page }) => {
  await backendRimborso(page, { rimborso: { ...RIMBORSO_INS, tipoMissione: 'E', trattamento: 'T', nazione: 1, dataInizioEstero: null, dataFineEstero: null } });
  await loginAndOpen(page, '/rimborso-missione/31');
  const frontiera = page.getByTestId('date-frontiera');
  await expect(frontiera.getByTestId('data-inizio')).toHaveValue('2026-11-20');
  await expect(frontiera.getByTestId('ora-fine')).toHaveValue('19:00');
  await expect(page.getByTestId('trattamento')).toContainText('Trattamento Alternativo');
});

