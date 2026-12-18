import { expect, Page, test } from '@playwright/test';

import { loginAndOpen, mockBackend } from './mock-backend';
import { backendOrdine, json, ORDINE_INS } from './ordine-mock';

/**
 * Dati in sola lettura con httpResource (blocco 10): se il server non risponde l'avviso resta nel riquadro, con
 * "Riprova", senza finestre che bloccano la pagina. Allegati: si trascinano sul riquadro, anche piu' di uno, e
 * ognuno mostra nome, dimensione e barra di avanzamento durante l'invio.
 */

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

/** La prima risposta di `rotta` e' un errore 500, le successive passano al backend simulato. */
async function primaInErrore(page: Page, rotta: RegExp) {
  let errori = 0;
  await page.route(rotta, (route) => {
    if (errori++ === 0) return route.fulfill({ status: 500, contentType: 'text/plain', body: 'errore' });
    return route.fallback();
  });
}

test('note di rilascio, FAQ e manuali: errore nel riquadro con "Riprova", poi i dati', async ({ page }) => {
  await mockBackend(page);
  await primaInErrore(page, /\/api\/rest\/config\/releaseNotes$/);
  await primaInErrore(page, /\/api\/rest\/config\/faq$/);
  await primaInErrore(page, /\/api\/rest\/manual$/);
  await loginAndOpen(page, '/release');

  const pagine = [
    { route: '/release', pagina: 'app-release-notes', pronta: (p: Page) => p.locator('app-release-notes').getByRole('heading', { name: /VERSIONE 5\.0\.6/ }) },
    { route: '/faq', pagina: 'app-faq', pronta: (p: Page) => p.locator('app-faq .accordion-item').first() },
    { route: '/manual', pagina: 'app-manual', pronta: (p: Page) => p.locator('app-manual tbody tr').first() },
  ];
  for (const { route, pagina, pronta } of pagine) {
    await page.evaluate((r) => (location.hash = `#${r}`), route);
    const riquadro = page.locator(pagina).getByTestId('errore-caricamento');
    await expect(riquadro).toBeVisible();
    // nessuna finestra di errore sopra la pagina
    await expect(page.locator('.finestra-pannello')).toHaveCount(0);
    await riquadro.getByTestId('riprova').click();
    await expect(pronta(page)).toBeVisible();
    await expect(riquadro).toHaveCount(0);
  }
});

test('allegati dell\'ordine: errore con "Riprova"; due file trascinati sul riquadro si caricano con nome, dimensione e barra', async ({ page }) => {
  await backendOrdine(page, ORDINE_INS);
  await page.route(/\/api\/rest\/ordineMissione\/viewAttachments\/\d+$/, (route) => json(route, []));
  await primaInErrore(page, /\/api\/rest\/ordineMissione\/viewAttachments\/\d+$/);
  // invio lento, per vedere le barre
  let rilascia = () => {};
  const attesa = new Promise<void>((r) => (rilascia = r));
  const inviati: string[] = [];
  await page.route(/\/api\/rest\/public\/ordineMissione\/uploadAllegati/, async (route) => {
    const corpo = route.request().postDataBuffer()?.toString('latin1') ?? '';
    const nome = /filename="([^"]+)"/.exec(corpo)?.[1] ?? '';
    inviati.push(nome);
    await attesa;
    return json(route, { id: `all-${nome}`, nomeFile: nome, idMissione: 2 });
  });
  await loginAndOpen(page, '/ordine-missione/2');
  await page.getByTestId('indice-sezione-allegati').click();

  const sezione = page.getByTestId('allegati');
  await expect(sezione.getByTestId('errore-caricamento')).toBeVisible();
  await sezione.getByTestId('riprova').click();
  await expect(sezione).toContainText('Nessun allegato.');

  // trascinamento: il riquadro si evidenzia, al rilascio partono due invii
  const zona = sezione.getByTestId('zona-allegati');
  const trascina = await page.evaluateHandle(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(['%PDF-1.4 '.repeat(200)], 'biglietto.pdf', { type: 'application/pdf' }));
    dt.items.add(new File(['%PDF-1.4'], 'ricevuta.pdf', { type: 'application/pdf' }));
    return dt;
  });
  await zona.dispatchEvent('dragenter', { dataTransfer: trascina });
  await expect(zona).toHaveClass(/allegati__zona--attiva/);
  await expect(zona).toContainText('Rilascia i file per caricarli');
  await zona.dispatchEvent('drop', { dataTransfer: trascina });
  await expect(zona).not.toHaveClass(/allegati__zona--attiva/);

  const invio = sezione.getByTestId('allegati-in-invio');
  await expect(invio.locator('li')).toHaveCount(2);
  await expect(invio.locator('li').first()).toContainText('biglietto.pdf');
  await expect(invio.locator('li').first()).toContainText('1,8 KB');
  await expect(invio.locator('li').nth(1)).toContainText('8 B');
  await expect(invio.getByRole('progressbar')).toHaveCount(2);
  await expect.poll(() => inviati.sort()).toEqual(['biglietto.pdf', 'ricevuta.pdf']);

  rilascia();
  await expect(invio).toHaveCount(0);
  await expect(sezione.getByRole('link', { name: 'biglietto.pdf' })).toBeVisible();
  await expect(sezione.getByRole('link', { name: 'ricevuta.pdf' })).toBeVisible();
});
