import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { loginAndOpen, mockBackend } from './mock-backend';
import { backendOrdine } from './ordine-mock';

/**
 * Assistente senza intelligenza artificiale e gratuito: risponde nel browser con parole chiave, FAQ e documenti
 * dell'utente (letti con gli elenchi dell'applicazione); i pulsanti portano alle pagine o a un nuovo ordine gia'
 * compilato, che l'utente controlla e salva da se'. Nessuna chiamata a servizi esterni.
 */

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

/** Scrive una domanda nel pannello e aspetta la risposta numero `n`. */
async function chiedi(page: import('@playwright/test').Page, domanda: string, n: number) {
  await page.getByTestId('assistente-campo').fill(domanda);
  await page.getByTestId('assistente-campo').press('Enter');
  await expect(page.getByTestId('assistente-risposta')).toHaveCount(n);
  return page.getByTestId('assistente-risposta').nth(n - 1);
}

test('FAQ, documenti dell\'utente e ordine precompilato, senza servizi esterni', async ({ page }) => {
  const { ctx } = await backendOrdine(page, null);
  const esterne: string[] = [];
  page.on('request', (r) => {
    if (/assistente|anthropic/.test(r.url())) esterne.push(r.url());
  });
  await loginAndOpen(page, '/');

  await page.getByTestId('assistente-apri').click();
  const pannello = page.getByTestId('assistente');
  await expect(pannello.getByRole('heading', { name: 'Assistente', exact: true })).toBeVisible();
  await expect(pannello).toContainText('senza intelligenza artificiale');
  // le domande frequenti, per gruppo; il testo lungo va a capo dentro il bordo del pulsante
  await expect(pannello.getByRole('heading', { level: 3 })).toHaveText(['I tuoi documenti', 'Ordine e autorizzazioni', 'Rimborso', 'Annullamenti, firme e stati']);
  await expect(pannello.getByTestId('assistente-suggerimento')).toHaveCount(13);
  for (const b of await pannello.getByTestId('assistente-suggerimento').all()) {
    expect(await b.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  }

  // FAQ (anche con un errore di battitura)
  const faq = await chiedi(page, 'Dove carico le ricevte?', 1);
  await expect(faq).toContainText('Dalle FAQ');
  await expect(faq).toContainText('Nella sezione Allegati del rimborso');

  // documenti dell'utente, letti con l'elenco degli ordini
  const ordini = await chiedi(page, 'A che punto sono i miei ordini?', 2);
  await expect(ordini).toContainText('ordini di missione nel');
  await expect(ordini.getByTestId('assistente-azione').first()).toContainText('Elenco ordini');
  await expect(ordini.getByTestId('assistente-azione').nth(1)).toContainText(/Apri l'ordine \d{4}\/\d+/);

  // richiesta a meta': chiede di scegliere invece di indovinare
  const annulla = await chiedi(page, 'vorrei annullare', 3);
  await expect(annulla).toContainText('Vuoi annullare un ordine di missione o un rimborso?');
  await expect(annulla.getByTestId('assistente-suggerimento')).toHaveText(['Voglio annullare un ordine', 'Voglio annullare un rimborso']);

  // nuovo ordine guidato: chiede cio' che manca, i pulsanti rispondono
  await page.getByTestId('assistente-suggerimento').first().click();
  await expect(page.getByTestId('assistente-risposta')).toHaveCount(4);
  await expect(page.getByTestId('assistente-risposta').nth(3).getByTestId('assistente-azione')).toContainText('Annullamento ordine');
  const destinazione = await chiedi(page, 'Prepara un nuovo ordine di missione', 5);
  await expect(destinazione).toContainText('Qual è la destinazione?');
  const date = await chiedi(page, 'castel gandolfo', 6);
  await expect(date).toContainText('In quali date è la missione a Castel Gandolfo?');
  const mese = await chiedi(page, 'dal 10 al 12', 7);
  await expect(mese).toContainText('di quale mese?');
  await expect(mese.getByTestId('assistente-suggerimento')).toHaveCount(2);
  const tipo = await chiedi(page, 'dal 10/03/2027 al 12/03/2027', 8);
  await expect(tipo).toContainText('in Italia o all\'estero?');
  await tipo.getByTestId('assistente-suggerimento').filter({ hasText: 'Missione in Italia' }).click();
  await expect(page.getByTestId('assistente-risposta')).toHaveCount(9);
  const proposta = page.getByTestId('assistente-risposta').nth(8);
  await expect(proposta).toContainText('missione in Italia a Castel Gandolfo dal 10/03/2027 al 12/03/2027');
  // solo l'ultima risposta ha i pulsanti delle scelte
  await expect(page.getByTestId('assistente-risposta').getByTestId('assistente-suggerimento')).toHaveCount(0);
  await proposta.getByTestId('assistente-azione').first().click();
  await expect(page).toHaveURL(/#\/ordine-missione$/);
  await expect(page.getByTestId('proposta-assistente')).toBeVisible();
  await expect(page.getByTestId('ordine-missione').getByTestId('destinazione')).toHaveValue('Castel Gandolfo');
  await expect(page.getByTestId('data-inizio')).toHaveValue('2027-03-10');
  await expect(page.getByTestId('ora-fine')).toHaveValue('19:00');
  // l'ordine non si salva da solo
  expect(ctx.ordini.filter((o) => o.method !== 'GET')).toEqual([]);

  // la proposta vale una volta: un altro nuovo ordine e' vuoto
  await page.goto('/#/');
  await expect(page.getByTestId('ordine-missione')).toHaveCount(0);
  await page.goto('/#/ordine-missione');
  await expect(page.getByTestId('ordine-missione').getByTestId('destinazione')).toHaveValue('');
  await expect(page.getByTestId('proposta-assistente')).toHaveCount(0);
  expect(esterne).toEqual([]);
});

test('pannello: accessibile, Invio e Maiusc+Invio, pulsanti verso le pagine, Esc e clic fuori chiudono, conversazione dopo F5', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/');

  await page.getByTestId('assistente-apri').click();
  const pannello = page.getByTestId('assistente');
  await expect(page.getByTestId('assistente-campo')).toBeFocused();
  const axe = await new AxeBuilder({ page }).include('[data-testid="assistente"]').analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  // Maiusc+Invio va a capo, Invio manda la domanda
  await page.getByTestId('assistente-campo').fill('ciao');
  await page.getByTestId('assistente-campo').press('Shift+Enter');
  await expect(page.getByTestId('assistente-domanda')).toHaveCount(0);
  await page.getByTestId('assistente-campo').fill('Ciao');
  await page.getByTestId('assistente-campo').press('Enter');
  const aiuto = page.getByTestId('assistente-risposta');
  await expect(aiuto.locator('.assistente__testo li')).toHaveCount(4);
  await expect(aiuto.locator('strong').first()).toHaveText('i tuoi documenti');
  await expect(aiuto.getByTestId('assistente-suggerimento').first()).toHaveText('A che punto sono i miei ordini?');

  // una domanda su una pagina: il pulsante porta li'
  const patente = await chiedi(page, 'Dove inserisco la patente?', 2);
  await patente.getByTestId('assistente-azione').click();
  await expect(page).toHaveURL(/#\/datiPatente$/);
  // aprendo una pagina il pannello si chiude, la conversazione resta
  await expect(pannello).toHaveCount(0);
  await page.getByTestId('assistente-apri').click();
  await expect(page.getByTestId('assistente-risposta')).toHaveCount(2);

  await page.getByTestId('assistente-campo').press('Escape');
  await expect(pannello).toHaveCount(0);
  await expect(page.getByTestId('assistente-apri')).toBeFocused();

  // clic fuori chiude
  await page.getByTestId('assistente-apri').click();
  await page.mouse.click(200, 600);
  await expect(pannello).toHaveCount(0);

  // dopo F5 la conversazione e' ancora li'; "Nuova conversazione" la svuota
  await page.reload();
  await page.getByTestId('assistente-apri').click();
  await expect(page.getByTestId('assistente-domanda')).toHaveCount(2);
  await page.getByTestId('assistente-nuova').click();
  await expect(page.getByTestId('assistente-domanda')).toHaveCount(0);
});
