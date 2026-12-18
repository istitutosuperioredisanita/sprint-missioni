import { expect, test } from '@playwright/test';

import { loginAndOpen, mockBackend } from './mock-backend';
import { backendOrdine, ORDINE_INS } from './ordine-mock';

/**
 * Componenti dell'interfaccia: intestazione del documento (chip di stato e percorso),
 * icone delle sezioni, riquadri delle richieste aggiuntive, barra dei pulsanti fissa, chip negli elenchi e in home.
 */

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

test('ordine in bozza: chip "Inserito", percorso al primo passo, richiesta taxi evidenziata, icone delle sezioni', async ({ page }) => {
  await backendOrdine(page, ORDINE_INS);
  await loginAndOpen(page, '/ordine-missione/2');
  const intestazione = page.getByTestId('stato-ordine');

  await expect(intestazione.getByTestId('chip-stato')).toHaveText(/Inserito/);
  await expect(intestazione.getByTestId('chip-stato')).toHaveClass(/stato-chip--neutro/);
  // flusso non inviato: niente chip del flusso
  await expect(intestazione.getByTestId('chip-flusso')).toHaveCount(0);
  const passi = intestazione.locator('.percorso__passo');
  await expect(passi).toHaveCount(4);
  await expect(intestazione.locator('[aria-current="step"]')).toHaveText(/Inserito/);
  await expect(intestazione.locator('.percorso')).toHaveAttribute('aria-label', 'Avanzamento del documento');

  // richieste aggiuntive: riquadri con icona; il taxi richiesto e' evidenziato, gli altri mezzi disabilitati
  await expect(page.getByTestId('taxi')).toHaveClass(/richiesta--attiva/);
  await expect(page.getByTestId('taxi').locator('.richiesta__segno')).toHaveAttribute('data-icona', 'check_circle');
  await expect(page.getByTestId('anticipo')).not.toHaveClass(/richiesta--attiva/);
  await expect(page.getByTestId('auto-propria')).toBeDisabled();

  // titolo di sezione con l'icona di Bootstrap Italia (pseudo-elemento con maschera SVG, ignorato dai lettori di schermo)
  const icona = await page
    .locator('app-ordine-missione .sezione--dati .sezione__titolo')
    .evaluate((h) => {
      const prima = getComputedStyle(h, '::before');
      return { contenuto: prima.content, maschera: prima.maskImage || prima.getPropertyValue('-webkit-mask-image'), larga: prima.width };
    });
  expect(icona.contenuto).toBe('""');
  expect(icona.maschera).toMatch(/^url\("data:image\/svg\+xml/);
  expect(icona.larga).toBe('20px');

  // desktop: barra dei pulsanti fissa in fondo alla finestra
  await expect(page.locator('app-ordine-missione .ordine__piede')).toHaveCSS('position', 'sticky');
});

test('ordine approvato: chip "Definitivo" e "Approvato", percorso completato', async ({ page }) => {
  await backendOrdine(page, { ...ORDINE_INS, stato: 'DEF', decodeStato: 'Definitivo', statoFlusso: 'APP' });
  await loginAndOpen(page, '/ordine-missione/2');
  const intestazione = page.getByTestId('stato-ordine');
  await expect(intestazione.getByTestId('chip-stato')).toHaveClass(/stato-chip--ok/);
  await expect(intestazione.getByTestId('chip-flusso')).toHaveText(/Approvato/);
  await expect(intestazione.locator('.percorso__passo--fatto')).toHaveCount(3);
  await expect(intestazione.locator('[aria-current="step"]')).toHaveText(/Approvato/);
  // documento definitivo: ogni sezione dell'indice ha la spunta verde, nessun punto grigio
  const indice = page.getByTestId('indice-sezioni');
  const voci = await indice.getByRole('button').count();
  expect(voci).toBeGreaterThan(2);
  await expect(indice.locator('.indice__ok')).toHaveCount(voci);
  await expect(indice.locator('.indice__punto')).toHaveCount(0);
});

test('indice delle sezioni: verde solo con il documento firmato (definitivo, anche se poi annullato)', async ({ page }) => {
  const indice = page.getByTestId('indice-sezioni');
  const allegati = indice.getByTestId('indice-sezione-allegati');
  const apri = async (ordine: Record<string, unknown>) => {
    await page.evaluate(() => (location.hash = '#/'));
    await backendOrdine(page, ordine);
    await page.evaluate(() => (location.hash = '#/ordine-missione/2'));
  };
  await backendOrdine(page, ORDINE_INS);
  await loginAndOpen(page, '/ordine-missione/2');
  // bozza, confermato, in firma: non firmato, le sezioni senza campi obbligatori restano grigie; quelle con i campi
  // obbligatori compilati hanno la spunta verde in ogni stato
  const completa = (id: string) => indice.getByTestId(`indice-sezione-${id}`).locator('.indice__ok');
  await expect(allegati.locator('.indice__punto')).toHaveCount(1);
  await expect(completa('dati')).toHaveCount(1);
  await expect(completa('spese')).toHaveCount(1);
  await apri({ ...ORDINE_INS, stato: 'CON', decodeStato: 'Confermato', statoFlusso: 'INS' });
  await expect(allegati.locator('.indice__punto')).toHaveCount(1);
  await expect(completa('dati')).toHaveCount(1);
  await expect(completa('spese')).toHaveCount(1);
  await apri({ ...ORDINE_INS, stato: 'INR', decodeStato: 'Inserito', statoFlusso: 'INV' });
  await expect(allegati.locator('.indice__punto')).toHaveCount(1);
  await expect(completa('dati')).toHaveCount(1);
  await expect(completa('spese')).toHaveCount(1);
  // definitivo e approvato: tutto verde
  await apri({ ...ORDINE_INS, stato: 'DEF', decodeStato: 'Definitivo', statoFlusso: 'APP' });
  await expect(allegati.locator('.indice__ok')).toHaveCount(1);
  await expect(indice.locator('.indice__punto')).toHaveCount(0);
  await expect(indice.getByTestId('indice-sezione-dati')).toContainText('campi obbligatori completi');
  // annullato dopo la firma: resta verde
  await apri({ ...ORDINE_INS, stato: 'ANA', decodeStato: "Annullato dopo l'approvazione", statoFlusso: 'ANA' });
  await expect(allegati.locator('.indice__ok')).toHaveCount(1);
  await expect(indice.locator('.indice__punto')).toHaveCount(0);
});

test('ordine respinto in firma: chip rosso e passo corrente segnalato; annullato senza percorso', async ({ page }) => {
  await backendOrdine(page, { ...ORDINE_INS, statoFlusso: 'RUS', commentoFlusso: 'Manca la firma' });
  await loginAndOpen(page, '/ordine-missione/2');
  const intestazione = page.getByTestId('stato-ordine');
  // respinto: un solo chip, quello dello stato, in rosso con lo stato del flusso
  await expect(intestazione.getByTestId('chip-stato')).toHaveClass(/stato-chip--errore/);
  await expect(intestazione.getByTestId('chip-stato')).toHaveText(/Respinto in Firma/);
  await expect(intestazione.getByTestId('chip-flusso')).toHaveCount(0);
  await expect(intestazione.locator('.percorso__passo--respinto')).toHaveCount(1);
  await expect(page.getByTestId('motivazione-flusso')).toContainText('Manca la firma');

  await backendOrdine(page, { ...ORDINE_INS, stato: 'ANN', decodeStato: 'Annullato' });
  await page.reload();
  await expect(page.getByTestId('stato-ordine').getByTestId('chip-stato')).toHaveClass(/stato-chip--errore/);
  await expect(page.getByTestId('stato-ordine').locator('.percorso')).toHaveCount(0);
});

test('elenco ordini: stato come chip colorato nella tabella', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('cerca').click();
  const chip = elenco.locator('td.col-stato app-stato-chip');
  await expect(chip).toHaveCount(2);
  await expect(chip.nth(0)).toHaveText(/Inserito/);
  await expect(chip.nth(0)).toHaveClass(/stato-chip--neutro/);
  await expect(chip.nth(1)).toHaveText(/Definitivo/);
  await expect(chip.nth(1)).toHaveClass(/stato-chip--ok/);
});

test('home: stato del flusso come chip colorato nei riquadri', async ({ page }) => {
  await mockBackend(page, {
    home: {
      ordini: [
        { id: 5, anno: 2026, numero: 3, uid: 'mario.rossi', decodeStatoFlusso: 'Respinto da Uo', statoFlussoRitornoHome: 'R', destinazione: 'Roma' },
      ],
    },
  });
  await loginAndOpen(page, '/');
  const chip = page.locator('app-home td.col-stato app-stato-chip').first();
  await expect(chip).toHaveText(/Respinto da Uo/);
  await expect(chip).toHaveClass(/stato-chip--errore/);
});

test('home: "Non inviato" ha sempre lo stesso chip grigio con l\'orologio, qualunque sia il modo in cui arriva dal server', async ({ page }) => {
  const doc = (id: number, extra: object) => ({
    id, anno: 2026, numero: id, uid: 'mario.rossi', uoRich: '000.000', destinazione: 'Roma', oggetto: 'Prova',
    dataInserimento: '2026-11-03T09:00:00', dataInizioMissione: '2026-11-20T08:00:00', dataFineMissione: '2026-11-21T19:00:00',
    statoFlussoRitornoHome: 'C', ...extra,
  });
  await mockBackend(page, {
    home: {
      // ordini da confermare: lo stato arriva come chiave di traduzione
      ordini: [doc(2, { translateStatoFlusso: 'stato-flusso.INS' })],
      // annullamenti da confermare: lo stato arriva come testo, a volte con maiuscole o spazi diversi
      annullamentiOrdini: [
        { id: 71, statoFlussoRitornoHome: 'C', decodeStatoFlusso: 'Non Inviato', ordineMissione: doc(7, {}) },
        { id: 72, statoFlussoRitornoHome: 'C', decodeStatoFlusso: 'NON  INVIATO', ordineMissione: doc(8, {}) },
      ],
    },
  });
  await loginAndOpen(page, '/');
  const chip = page.locator('app-home td.col-stato app-stato-chip');
  await expect(chip).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    await expect(chip.nth(i)).toHaveClass(/stato-chip--neutro/);
    await expect(chip.nth(i).locator('app-icona')).toHaveAttribute('data-icona', 'schedule');
  }
  await expect(chip.nth(0)).toHaveText(/Non Inviato/);
});

test('home: stato fisso per riquadro, uguale per ogni tipo di documento (Non inviato, Confermato, Inviato)', async ({ page }) => {
  const doc = (id: number, ritorno: string, extra: object = {}) => ({
    id, anno: 2026, numero: id, uid: 'mario.rossi', uoRich: '000.000', destinazione: 'Roma', oggetto: 'Prova',
    dataInserimento: '2026-11-03T09:00:00', dataInizioMissione: '2026-11-20T08:00:00', dataFineMissione: '2026-11-21T19:00:00',
    statoFlussoRitornoHome: ritorno, ...extra,
  });
  const ann = (id: number, ritorno: string, chiave: 'ordineMissione' | 'rimborsoMissione', testo?: string) => ({
    id, statoFlussoRitornoHome: ritorno, decodeStatoFlusso: testo, [chiave]: doc(id + 100, ritorno),
  });
  await mockBackend(page, {
    home: {
      // il testo del server non conta: decide il riquadro
      ordini: [doc(1, 'C', { translateStatoFlusso: 'stato-flusso.INS' }), doc(2, 'V'), doc(3, 'D', { decodeStatoFlusso: 'Alla Firma Uo Spesa' })],
      rimborsi: [doc(11, 'C', { translateStatoFlusso: 'stato-flusso.INS' }), doc(12, 'V'), doc(13, 'D', { decodeStatoFlusso: 'Alla Firma Uo' })],
      annullamentiOrdini: [ann(21, 'C', 'ordineMissione', 'Non Inviato'), ann(22, 'V', 'ordineMissione'), ann(23, 'D', 'ordineMissione', 'Alla Firma Uo')],
      annullamentiRimborsi: [ann(31, 'C', 'rimborsoMissione')],
    },
  });
  await loginAndOpen(page, '/');
  const attesi: [string, string, string, RegExp][] = [
    ['ordini-da-confermare', 'Non Inviato', 'schedule', /neutro/],
    ['rimborsi-da-confermare', 'Non Inviato', 'schedule', /neutro/],
    ['annullamenti-da-confermare', 'Non Inviato', 'schedule', /neutro/],
    ['annullamenti-rimborsi-da-confermare', 'Non Inviato', 'schedule', /neutro/],
    ['ordini-da-validare', 'Confermato', 'fact_check', /confermato/],
    ['rimborsi-da-validare', 'Confermato', 'fact_check', /confermato/],
    ['annullamenti-da-validare', 'Confermato', 'fact_check', /confermato/],
    ['ordini-da-approvare', 'Inviato', 'forward_to_inbox', /attesa/],
    ['rimborsi-da-approvare', 'Inviato', 'forward_to_inbox', /attesa/],
    ['annullamenti-da-approvare', 'Inviato', 'forward_to_inbox', /attesa/],
  ];
  for (const [id, testo, icona, tono] of attesi) {
    const chip = page.getByTestId(`riquadro-${id}`).locator('td.col-stato app-stato-chip');
    await expect(chip, id).toHaveCount(1);
    await expect(chip, id).toContainText(testo);
    await expect(chip.locator('app-icona'), id).toHaveAttribute('data-icona', icona);
    await expect(chip, id).toHaveClass(tono);
  }
});
