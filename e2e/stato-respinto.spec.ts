import { expect, test } from '@playwright/test';

import { loginAndOpen, mockBackend, TEST_ACCOUNT, TEST_ORDINI } from './mock-backend';
import { backendOrdine, ORDINE_INS } from './ordine-mock';

/** Solo il respingimento da Uo Spesa cambia lo stato: il respingimento del validatore resta "Inserito". */

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

test('ordine respinto in firma: un solo stato, quello del flusso, in rosso', async ({ page }) => {
  await backendOrdine(page, { ...ORDINE_INS, statoFlusso: 'RUS', decodeStatoFlusso: 'Respinto da Uo Spesa', commentoFlusso: 'Importo errato' });
  await loginAndOpen(page, '/ordine-missione/2');
  const intestazione = page.getByTestId('stato-ordine');
  await expect(intestazione.getByTestId('chip-stato')).toHaveText(/Respinto da Uo Spesa/);
  await expect(intestazione.getByTestId('chip-stato')).toHaveClass(/stato-chip--errore/);
  await expect(intestazione.getByTestId('chip-flusso')).toHaveCount(0);
  await expect(intestazione).not.toContainText('Inserito -');
});

test('ordine respinto dal validatore: resta "Inserito", niente stato di respingimento', async ({ page }) => {
  await backendOrdine(page, { ...ORDINE_INS, noteRespingi: 'Manca il CUP' });
  await loginAndOpen(page, '/ordine-missione/2');
  const chip = page.getByTestId('stato-ordine').getByTestId('chip-stato');
  await expect(chip).toHaveText(/Inserito/);
  await expect(chip).not.toHaveClass(/stato-chip--errore/);
  await expect(page.getByTestId('stato-ordine')).not.toContainText('Respinto');
});

test('annullamento respinto in firma: solo "Respinto da Uo Spesa" nell\'intestazione', async ({ page }) => {
  await mockBackend(page, {
    annullamenti: {
      'ordine-78': {
        id: 78, anno: 2026, numero: 14, uid: TEST_ACCOUNT.login, stato: 'INS', decodeStato: 'Inserito', statoFlusso: 'RUS',
        decodeStatoFlusso: 'Respinto da Uo Spesa', commentoFlusso: 'RIFIUTO TEST', ordineMissione: TEST_ORDINI[0],
      },
    },
  });
  await loginAndOpen(page, '/annullamento-ordine-missione/78');
  const intestazione = page.locator('app-annullamento-ordine app-intestazione-documento');
  await expect(intestazione.getByTestId('chip-stato')).toHaveText(/Respinto da Uo Spesa/);
  await expect(intestazione.getByTestId('chip-stato')).toHaveClass(/stato-chip--errore/);
  await expect(intestazione.getByTestId('chip-flusso')).toHaveCount(0);
  await expect(page.getByTestId('motivazione-flusso')).toContainText('RIFIUTO TEST');
});

test('elenco ordini: le righe respinte mostrano lo stato del respingimento', async ({ page }) => {
  const ordini = [
    { ...TEST_ORDINI[0], statoFlusso: 'RUS', decodeStatoFlusso: 'Respinto da Uo Spesa' },
    { ...TEST_ORDINI[0], id: 3, numero: 13, noteRespingi: 'Date errate' },
    TEST_ORDINI[1],
  ];
  await mockBackend(page, { ordini });
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('anno').fill('2026');
  await elenco.getByTestId('cerca').click();
  await expect(elenco.getByTestId('conteggio')).toHaveText('3 risultati');
  await expect(elenco).toContainText('Respinto da Uo Spesa');
  await expect(elenco.locator('tbody')).not.toContainText('Respinto dal validatore');
  await expect(elenco).toContainText('Definitivo');
});

test('home: nei riquadri da confermare un documento respinto mostra lo stato del respingimento, non "Non Inviato"', async ({ page }) => {
  const missione = { id: 7, anno: 2026, numero: 70, dataInserimento: '2026-10-02T09:00:00', uid: 'mario.rossi', uoRich: '000.000', destinazione: 'test3', oggetto: 'test3' };
  await mockBackend(page, {
    home: {
      annullamentiOrdini: [
        { id: 71, stato: 'INS', statoFlusso: 'RUS', decodeStatoFlusso: 'Respinto da Uo Spesa', statoFlussoRitornoHome: 'C', ordineMissione: missione },
        { id: 72, stato: 'INS', statoFlusso: 'INS', decodeStatoFlusso: 'Non Inviato', statoFlussoRitornoHome: 'C', ordineMissione: { ...missione, id: 8, numero: 103 } },
      ],
    },
  });
  await loginAndOpen(page, '/');
  const righe = page.locator('tr.riquadro__riga');
  const respinta = righe.filter({ hasText: '70' }).filter({ hasText: 'test3' }).first();
  await expect(respinta).toContainText('Respinto da Uo Spesa');
  await expect(respinta.locator('app-stato-chip.stato-chip--errore')).toHaveCount(1);
  await expect(righe.filter({ hasText: '103' }).first()).toContainText('Non Inviato');
});
