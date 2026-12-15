import { expect, Page, test } from '@playwright/test';

import { loginAndOpen, mockBackend, TEST_ORDINI } from './mock-backend';

/**
 * Elenchi veloci (tabella, export, dipendenti della UO), interfaccia anche in inglese,
 * pagina FAQ con ricerca e categorie.
 */

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

/** Tanti ordini, per misurare il disegno della tabella. */
const molti = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ ...TEST_ORDINI[0], id: 1000 + i, numero: i + 1, destinazione: `Citta ${i + 1}` }));

/** Numero massimo di righe di tabella presenti insieme nella pagina, da ora in poi. */
async function contaRighe(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { massimoRighe: number };
    w.massimoRighe = 0;
    new MutationObserver(() => {
      w.massimoRighe = Math.max(w.massimoRighe, document.querySelectorAll('tr.tabella__riga').length);
    }).observe(document.body, { childList: true, subtree: true });
  });
  return () => page.evaluate(() => (window as unknown as { massimoRighe: number }).massimoRighe);
}

test('elenco con 600 ordini: la tabella disegna solo la pagina, anche al primo giro', async ({ page }) => {
  await mockBackend(page, { ordini: molti(600) });
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  const massimo = await contaRighe(page);
  const t = Date.now();
  await elenco.getByTestId('cerca').click();
  await expect(elenco.getByTestId('conteggio')).toHaveText('600 risultati');
  await expect(elenco.locator('tr.tabella__riga')).toHaveCount(10);
  expect(await massimo()).toBeLessThanOrEqual(10); // prima: tutte le 600 righe per un attimo
  expect(Date.now() - t).toBeLessThan(5000);

  // cambio pagina e ordinamento restano sulla pagina corrente
  await page.getByRole('button', { name: 'Pagina successiva' }).click();
  await expect(elenco.locator('tr.tabella__riga').first()).toContainText('Citta 11');
  await expect(elenco.getByRole('button', { name: 'Pagina 2', exact: true })).toHaveAttribute('aria-current', 'page');
  await elenco.locator('th', { hasText: 'Numero' }).click();
  await expect(elenco.locator('th', { hasText: 'Numero' })).toHaveAttribute('aria-sort', 'ascending');
  await expect(elenco.getByTestId('intervallo')).toHaveText('11 – 20 di 600');
  await expect(elenco.locator('tr.tabella__riga')).toHaveCount(10);
  expect(await massimo()).toBeLessThanOrEqual(10);
});

test('export Excel: barra "Operazione in corso" durante la preparazione, poi il file', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  // ExcelJS lento a scaricarsi: il clic arriva mentre la libreria e' ancora in download e si vede la barra
  await page.route(/\/chunk-[\w-]+\.js$/, async (route) => {
    await new Promise((r) => setTimeout(r, 3000));
    await route.continue();
  });
  await elenco.getByTestId('cerca').click();
  await expect(elenco.getByTestId('conteggio')).toHaveText('2 risultati');
  const download = page.waitForEvent('download');
  await elenco.getByTestId('excel').click();
  await expect(page.getByText('Operazione in corso')).toBeVisible();
  await download;
  await expect(page.getByText('Operazione in corso')).toHaveCount(0);
});

/** Backend delle persone di una UO: tante persone, ognuna con la sua chiamata a SIGLA. */
async function backendUo(page: Page, numero: number) {
  const stato = { inVolo: 0, massimo: 0, terzi: 0, personForUo: 0 };
  await page.route(/\/api\/rest\/(personForUo|direttore|terzoPerCompenso)/, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('personForUo')) {
      stato.personForUo++;
      const persone = Array.from({ length: numero }, (_, i) => ({ uid: `p${i}`, nome: `Nome${i}`, cognome: `Cognome${i}`, matricola: String(i + 1), codice_fiscale: `CF${i}` }));
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(persone) });
    }
    if (path.endsWith('direttore')) return route.fulfill({ status: 200, contentType: 'application/json', body: '""' });
    stato.terzi++;
    stato.inVolo++;
    stato.massimo = Math.max(stato.massimo, stato.inVolo);
    await new Promise((r) => setTimeout(r, 40));
    stato.inVolo--;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ elements: [] }) });
  });
  return stato;
}

const getPersons = (page: Page, uo: string) =>
  page.evaluate(
    (u) =>
      new Promise<unknown[]>((resolve, reject) => {
        const injector = (window as any).missioni;
        injector.get('ProxyService').getPersons(u).then(resolve, reject);
      }),
    uo,
  );

test('dipendenti della UO: al massimo 4 chiamate SIGLA insieme, e dopo F5 l\'elenco arriva dalla sessione', async ({ page }) => {
  await mockBackend(page);
  const stato = await backendUo(page, 30);
  await loginAndOpen(page, '/');
  const elenco = await getPersons(page, '000.010');
  expect(elenco).toHaveLength(30);
  expect(stato.terzi).toBe(30);
  expect(stato.massimo).toBeLessThanOrEqual(4);

  // dopo l'aggiornamento della pagina nessuna nuova chiamata (cache di 10 minuti nella sessione del browser)
  await page.reload();
  await expect(page.locator('app-home')).toHaveCount(1);
  const t = Date.now();
  expect(await getPersons(page, '000.010')).toEqual(elenco);
  expect(Date.now() - t).toBeLessThan(500);
  expect(stato.personForUo).toBe(1);
  expect(stato.terzi).toBe(30);

  // disconnettendosi la cache si svuota
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('missioni-cache-persone|')))).toHaveLength(1);
  await page.locator('app-menu').getByTestId('menu-esci').click();
  await expect.poll(() => page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('missioni-cache-persone|')))).toEqual([]);
});

test('lingua inglese: menu, tabella, paginatore, attributo lang e scelta ricordata', async ({ page, context }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const menu = page.locator('app-menu');
  await menu.getByTestId('menu-lingua').click();
  const pannello = page.locator('.menu__pannello');
  await expect(pannello.getByRole('menuitem')).toHaveText(['Italiano', 'English']);
  await pannello.getByRole('menuitem', { name: 'English' }).click();

  await expect(menu.getByTestId('menu-lingua')).toContainText('Language');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const elenco = page.locator('app-elenco-ordini');
  await expect(elenco.getByRole('heading', { level: 2 })).toHaveText('Mission orders');
  await elenco.getByTestId('cerca').click();
  await expect(elenco.getByTestId('conteggio')).toHaveText('2 results');
  await expect(elenco.locator('th', { hasText: 'Destination' })).toBeVisible();
  await expect(page.getByTestId('paginatore')).toContainText('Items per page:');
  await expect(page.getByTestId('paginatore')).toContainText('1 – 2 of 2');
  await expect.poll(async () => (await context.cookies()).find((c) => c.name === 'NG_TRANSLATE_LANG_KEY')?.value).toBe('en');

  // ricaricando resta l'inglese
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('app-elenco-ordini').getByRole('heading', { level: 2 })).toHaveText('Mission orders');

  // e si torna all'italiano
  await menu.getByTestId('menu-lingua').click();
  await pannello.getByRole('menuitem', { name: 'Italiano' }).click();
  await expect(page.locator('app-elenco-ordini').getByRole('heading', { level: 2 })).toHaveText('Elenco ordini di missione');
  await expect(page.locator('html')).toHaveAttribute('lang', 'it');
});

test('le traduzioni inglesi coprono tutte le chiavi italiane', async ({ request, baseURL }) => {
  const piatte = (o: Record<string, unknown>, p = ''): string[] =>
    Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? piatte(v as Record<string, unknown>, `${p}${k}.`) : [`${p}${k}`]));
  const it = await (await request.get(`${baseURL}/i18n/it.json`)).json();
  const en = await (await request.get(`${baseURL}/i18n/en.json`)).json();
  const chiaviEn = new Set(piatte(en));
  expect(piatte(it).filter((k) => !chiaviEn.has(k))).toEqual([]);
});

const FAQ = [
  { tipo: 'Ordine di Missione', anomalia: 'Istituto non corretto', risposta: 'Aggiornare Gestione Istituti.' },
  { tipo: 'Rimborso Missione', anomalia: 'Perché non esiste un inquadramento valido?', risposta: 'Aspettare il 22 del mese.\n\nLinee guida § 5.2' },
  { tipo: 'Rimborso Missione', anomalia: 'Dove carico le ricevute?', risposta: 'Nella sezione Allegati.' },
  { tipo: "Uso dell'applicazione", anomalia: "Come cambio la lingua dell'interfaccia?", risposta: 'Dal menu Lingua.' },
];

test('FAQ: ricerca senza accenti con evidenziazione, categorie, apri e chiudi tutte, rimando ai manuali', async ({ page }) => {
  await mockBackend(page);
  await page.route(/\/api\/rest\/config\/faq$/, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(FAQ) }));
  await loginAndOpen(page, '/faq');
  const faq = page.locator('app-faq');
  await expect(faq.getByTestId('faq-conteggio')).toHaveText('4 domande');
  await expect(faq.locator('.accordion-item')).toHaveCount(4);

  // ricerca: "perche" trova "Perché", la parola e' evidenziata e la risposta e' gia' aperta
  await faq.getByTestId('faq-cerca').fill('perche inquadramento');
  await expect(faq.locator('.accordion-item')).toHaveCount(1);
  await expect(faq.getByTestId('faq-conteggio')).toContainText('1 di 4 domande');
  await expect(faq.locator('mark').first()).toHaveText('Perché');
  await expect(faq.getByText('Aspettare il 22 del mese.')).toBeVisible();
  // il riferimento al manuale e' un collegamento alla pagina Manuali, non testo della risposta
  await expect(faq.getByTestId('faq-riferimento')).toHaveText(/Linee guida § 5\.2/);
  await expect(faq.getByTestId('faq-riferimento')).toHaveAttribute('href', '#/manual');
  await expect(faq.locator('.faq__answer', { hasText: 'Linee guida' })).toHaveCount(0);

  await faq.getByTestId('faq-cerca').fill('parola che non esiste');
  await expect(faq.getByTestId('faq-nessun-risultato')).toBeVisible();
  await faq.getByTestId('faq-nessun-risultato').getByRole('button', { name: 'Mostra tutte' }).click();
  await expect(faq.locator('.accordion-item')).toHaveCount(4);

  // categorie con il numero di domande
  const categorie = faq.getByTestId('faq-categorie');
  await expect(categorie.getByRole('button')).toHaveText(['Tutte (4)', 'Ordine di Missione (1)', 'Rimborso Missione (2)', "Uso dell'applicazione (1)"]);
  await categorie.getByRole('button', { name: 'Rimborso Missione (2)' }).click();
  await expect(categorie.getByRole('button', { name: 'Rimborso Missione (2)' })).toHaveAttribute('aria-pressed', 'true');
  await expect(faq.locator('.accordion-item')).toHaveCount(2);
  await categorie.getByRole('button', { name: 'Tutte (4)' }).click();
  await expect(faq.locator('.accordion-item')).toHaveCount(4);

  // ogni domanda si apre e si chiude dal suo pulsante (aria-expanded)
  const prima = faq.locator('.accordion-button').first();
  await expect(prima).toHaveAttribute('aria-expanded', 'false');
  await prima.click();
  await expect(prima).toHaveAttribute('aria-expanded', 'true');
  await expect(faq.locator('.accordion-item.faq__voce--aperta')).toHaveCount(1);
  await prima.click();
  await expect(prima).toHaveAttribute('aria-expanded', 'false');

  await faq.getByTestId('faq-apri-tutte').click();
  await expect(faq.locator('.accordion-item.faq__voce--aperta')).toHaveCount(4);
  await faq.getByTestId('faq-chiudi-tutte').click();
  await expect(faq.locator('.accordion-item.faq__voce--aperta')).toHaveCount(0);

  await expect(faq.getByRole('link', { name: 'Consulta i manuali' })).toHaveAttribute('href', '#/manual');
});

test('FAQ del backend: faq.json e\' ricavato dal manuale "Linee guida gestione missioni ISS"', async () => {
  const { readFile } = await import('node:fs/promises');
  const testo = (await readFile('src/main/resources/it/cnr/missioni/sourceData/faq.json', 'utf-8')).replace(/^\uFEFF/, '');
  const dati = JSON.parse(testo) as { elencoFaq: { tipo: string; anomalia: string; risposta: string }[] };
  expect(dati.elencoFaq.length).toBeGreaterThanOrEqual(40);
  // categorie = capitoli del manuale, nell'ordine del manuale
  const categorie = [...new Set(dati.elencoFaq.map((f) => f.tipo))];
  expect(categorie[0]).toMatch(/^1\. /);
  expect(categorie).toContain('3. Autorizzazioni aggiuntive');
  expect(categorie).toContain('5. Rimborso della missione');
  // ogni risposta cita la sezione del manuale e non rimanda ad altri applicativi
  for (const f of dati.elencoFaq) {
    expect(f.anomalia && f.risposta).toBeTruthy();
    expect(f.risposta).toMatch(/\n\nLinee guida § [\d.]+$/);
  }
  expect(testo).not.toMatch(/Missioni CNR/);
});

test('elenco: data di inserimento "gg/mm/aaaa" del server, anche con giorno > 12; righe complete e paginatore corretto', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  // come in produzione: LocalDate in "gg/mm/aaaa" (MyObjectMapperProvider); qualche valore assente o non valido
  const giorni = ['03/12/2026', '28/11/2026', '', '24/10/2026', 'data non valida', '11/06/2026'];
  const ordini = molti(25).map((o, i) => ({ ...o, dataInserimento: giorni[i % giorni.length] || null }));
  await mockBackend(page, { ordini });
  await loginAndOpen(page, '/elenco-ordini-missione');
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('cerca').click();
  await expect(elenco.getByTestId('conteggio')).toHaveText('25 risultati');
  await expect(elenco.locator('tr.tabella__riga')).toHaveCount(10);
  const righe = elenco.locator('tr.tabella__riga');
  // giorno e mese non si invertono: "03/12/2026" resta il 3 dicembre, "28/11/2026" non sparisce
  await expect(righe.nth(0).locator('td').nth(2)).toHaveText('03/12/2026');
  await expect(righe.nth(1).locator('td').nth(2)).toHaveText('28/11/2026');
  await expect(righe.nth(3).locator('td').nth(2)).toHaveText('24/10/2026');
  await expect(righe.nth(5).locator('td').nth(2)).toHaveText('11/06/2026');
  // ogni riga e' completa fino all'ultima (prima il pipe date lanciava un errore e le righe restavano a meta')
  for (const riga of await righe.all()) {
    await expect(riga.locator('td').nth(5)).not.toHaveText('');
  }
  await expect(elenco.getByTestId('intervallo')).toHaveText('1 – 10 di 25');
  // ordinamento per data: il 3 dicembre viene dopo il 28 novembre
  await elenco.locator('th', { hasText: /^\s*Data\s*$/ }).click();
  await elenco.locator('th', { hasText: /^\s*Data\s*$/ }).click();
  await expect(righe.nth(0).locator('td').nth(2)).toHaveText('03/12/2026');
  expect(errors).toEqual([]);
});

test('stampa elenco: tutte le righe e tutte le colonne, senza menu e piede', async ({ page }) => {
  await mockBackend(page, { ordini: molti(25) });
  await loginAndOpen(page, '/elenco-ordini-missione');
  await page.locator('app-elenco-ordini').getByTestId('cerca').click();
  await expect(page.locator('tr.tabella__riga')).toHaveCount(10);

  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await expect(page.locator('tr.tabella__riga')).toHaveCount(25);
  await expect(page.locator('app-menu')).toBeHidden();
  await expect(page.locator('.it-footer')).toBeHidden();
  const taglia = await page.locator('.tabella__scroll').evaluate((e) => e.scrollWidth - e.clientWidth);
  expect(taglia).toBeLessThanOrEqual(1);
  // titoli come testo (Chrome li ripete su ogni foglio), su una riga; numeri e date senza andare a capo
  await expect(page.locator('.tabella__ordina').first()).toBeHidden();
  await expect(page.locator('.tabella__titolo-stampa').first()).toBeVisible();
  expect(await page.locator('.tabella__titolo-stampa').first().evaluate((e) => getComputedStyle(e, '::after').content)).toBe('"Anno"');
  const aCapo = await page.evaluate(() => ({
    titolo: getComputedStyle(document.querySelector('.tabella__intestazione th')!).whiteSpace,
    data: getComputedStyle(document.querySelector('td.tipo-dataOra')!).whiteSpace,
    parole: getComputedStyle(document.querySelector('td.col-numero')!).wordBreak,
  }));
  expect(aCapo).toEqual({ titolo: 'nowrap', data: 'nowrap', parole: 'normal' });

  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await page.emulateMedia({ media: 'screen' });
  await expect(page.locator('tr.tabella__riga')).toHaveCount(10);
});
