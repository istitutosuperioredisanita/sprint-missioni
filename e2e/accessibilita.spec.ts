import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';
import { loginAndOpen, mockBackend } from './mock-backend';
import { backendOrdine, ORDINE_INS } from './ordine-mock';

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});
/**
 * Accessibilita': controllo automatico axe-core (regole WCAG 2.1 A e AA: contrasti, etichette, ruoli ARIA, nomi
 * dei pulsanti, zoom...) su tutte le pagine utente, piu' navigazione da tastiera.
 * Le pagine si controllano a gruppi, con un solo accesso per gruppo: i problemi di tutte le pagine del gruppo si
 * raccolgono e si mostrano insieme.
 */
const REGOLE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/** Problemi axe della pagina aperta, quando l'elemento `sel` c'e' e la rete e' ferma. */
async function problemiAxe(page: Page, nome: string, sel: string): Promise<string[]> {
  await page.locator(sel).first().waitFor();
  await page.waitForLoadState('networkidle');
  const r = await new AxeBuilder({ page }).withTags(REGOLE).analyze();
  return r.violations.map((v) => `${nome}: ${v.id} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`);
}

async function axe(page: Page, nome: string, sel: string) {
  expect(await problemiAxe(page, nome, sel)).toEqual([]);
}

/** Dopo il login: servizi SIGLA dei dettagli di spesa e dipendente di lavoro in sessione (come fa l'ordine). */
async function preparaSessione(page: Page) {
  await page.evaluate(() => {
    const w = window as any; const inj = w.missioni; const proxy = inj.get('ProxyService');
    proxy.getTipiSpesa = () => Promise.resolve({ data: { elements: [] } });
    proxy.getTipiPasto = () => Promise.resolve({ data: { elements: [] } });
    proxy.getRimborsoKm = () => Promise.resolve({ data: { elements: [{ indennita_chilometrica: 0.35 }] } });
    inj.get('sessione').storageSet('accountWork', { ...inj.get('sessione').storageGet('account'), comuneNascita: 'ROMA' });
  });
}

async function apri(page: Page, route: string) {
  await loginAndOpen(page, '/');
  await preparaSessione(page);
  await page.evaluate((r) => (location.hash = `#${r}`), route);
}

/** Pagina da controllare: indirizzo, elemento da attendere e, se serve, cosa fare prima del controllo. */
interface PaginaAxe {
  nome: string;
  route: string;
  sel: string;
  prima?: (page: Page) => Promise<void>;
}

/** Controlla le pagine una dopo l'altra nella stessa sessione e verifica che nessuna abbia problemi. */
async function axePagine(page: Page, pagine: PaginaAxe[]) {
  const problemi: string[] = [];
  for (const p of pagine) {
    await page.evaluate((r) => (location.hash = `#${r}`), p.route);
    await p.prima?.(page);
    problemi.push(...(await problemiAxe(page, p.nome, p.sel)));
  }
  expect(problemi).toEqual([]);
}

test('axe: login', async ({ page }) => { await mockBackend(page); await page.goto('/#/login'); await axe(page, 'login', 'app-login input'); });

test('axe: pagine di consultazione, elenchi, anagrafiche, account', async ({ page }) => {
  test.setTimeout(120000);
  await mockBackend(page);
  await loginAndOpen(page, '/');
  await axePagine(page, [
    { nome: 'home', route: '/', sel: 'app-home' },
    { nome: 'elenco', route: '/elenco-ordini-missione', sel: 'tr.tabella__riga', prima: (p) => p.getByTestId('cerca').click() },
    {
      nome: 'elenco con filtri',
      route: '/elenco-ordini-missione',
      sel: 'app-filtri-attivi',
      prima: async (p) => {
        const elenco = p.locator('app-elenco-ordini');
        await elenco.getByTestId('filtri-avanzati').click();
        await elenco.getByTestId('anno').fill('2026');
        await elenco.getByTestId('cerca').click();
      },
    },
    {
      nome: 'menu azioni della riga',
      route: '/elenco-ordini-missione',
      sel: '[data-testid="menu-azioni"]',
      prima: async (p) => {
        await p.getByTestId('cerca').click();
        await p.locator('tr.tabella__riga').first().getByTestId('azioni-riga').click();
      },
    },
    {
      nome: 'anteprima del documento',
      route: '/elenco-ordini-missione',
      sel: '[data-testid="anteprima"] app-allegati-ordine',
      prima: async (p) => {
        await p.keyboard.press('Escape');
        await p.locator('tr.tabella__riga').first().getByTestId('azioni-riga').click();
        await p.getByTestId('azione-anteprima').click();
      },
    },
    { nome: 'elenco rimborsi', route: '/elenco-rimborsi-missione', sel: 'app-elenco-rimborsi', prima: (p) => p.keyboard.press('Escape') },
    { nome: 'da rendere definitivi', route: '/ordini-missione-da-rendere-definitivi', sel: 'app-ordini-da-rendere-definitivi' },
    { nome: 'faq', route: '/faq', sel: 'app-faq input' },
    { nome: 'manuali', route: '/manual', sel: 'app-manual' },
    { nome: 'note di rilascio', route: '/release', sel: 'app-release-notes' },
    { nome: 'anagrafica auto', route: '/autoPropria', sel: 'app-auto-propria' },
    { nome: 'patente', route: '/datiPatente', sel: 'app-dati-patente' },
    { nome: 'impostazioni', route: '/settings', sel: 'app-settings input' },
    { nome: 'password', route: '/password', sel: 'app-password input' },
    { nome: 'annullamento ordine', route: '/annullamento-ordine-missione', sel: 'app-annullamento-ordine' },
    { nome: 'annullamento rimborso', route: '/annullamento-rimborso-missione', sel: 'app-annullamento-rimborso' },
    { nome: 'errore', route: '/error', sel: 'app-error-page' },
  ]);
});

test('axe: richieste dell\'ordine e dettagli delle spese', async ({ page }) => {
  test.setTimeout(120000);
  await mockBackend(page);
  await loginAndOpen(page, '/');
  await preparaSessione(page);
  await axePagine(page, [
    { nome: 'taxi', route: '/ordine-missione/taxi/2/N', sel: 'app-mezzo-ordine[data-mezzo="taxi"] app-campo' },
    { nome: 'auto', route: '/ordine-missione/auto-propria/2/N', sel: 'app-mezzo-ordine[data-mezzo="autoPropria"] app-campo' },
    { nome: 'noleggio', route: '/ordine-missione/autoNoleggio/2/N', sel: 'app-mezzo-ordine[data-mezzo="autoNoleggio"] app-campo' },
    { nome: 'anticipo', route: '/ordine-missione/richiesta-anticipo/2/N', sel: 'app-richiesta-anticipo' },
    { nome: 'dettagli', route: '/ordine-missione/ordine-missione-dettagli/2/N/2026-10-20T08:00:00/2026-10-22T19:00:00', sel: 'app-ordine-dettagli h2' },
    { nome: 'dettagli rimborso', route: '/rimborso-missione/rimborso-missione-dettagli/31/N/2026-11-20T08:00:00/2026-11-22T19:00:00', sel: 'app-rimborso-dettagli h2' },
  ]);
});

test('axe: ordine in bozza, con il riepilogo degli errori e con la finestra "Esci senza salvare"', async ({ page }) => {
  await backendOrdine(page, ORDINE_INS);
  await loginAndOpen(page, '/ordine-missione/2');
  await axe(page, 'ordine', 'app-ordine-missione app-campo');
  await page.getByTestId('oggetto').fill('');
  await page.getByTestId('salva').click();
  await axe(page, 'ordine con errori', '[data-testid="riepilogo-errori"]');
  await page.locator('app-ordine-missione').getByTestId('chiudi').click();
  await expect(page.locator('cdk-dialog-container')).toContainText('Hai fatto delle modifiche');
  await axe(page, 'finestra di uscita', 'cdk-dialog-container');
});

test('axe: ordine nuovo', async ({ page }) => { await backendOrdine(page, null); await loginAndOpen(page, '/ordine-missione'); await axe(page, 'ordine nuovo', 'app-ordine-missione app-campo'); });

test('axe: ordine in sola lettura e rimborso salvato', async ({ page }) => {
  await backendOrdine(page, { ...ORDINE_INS, stato: 'DEF', statoFlusso: 'APP', decodeStato: 'Definitivo' });
  await loginAndOpen(page, '/');
  await axePagine(page, [
    { nome: 'ordine definitivo', route: '/ordine-missione/2', sel: 'app-ordine-missione app-campo' },
    { nome: 'rimborso salvato', route: '/rimborso-missione/31', sel: 'app-rimborso-missione app-campo' },
  ]);
});

test('axe: rimborso nuovo', async ({ page }) => { await backendOrdine(page, { ...ORDINE_INS, stato: 'DEF', statoFlusso: 'APP' }, { rimborso: null, anticipo: null }); await loginAndOpen(page, '/rimborso-missione'); await page.keyboard.press('Escape'); await axe(page, 'rimborso', 'app-rimborso-missione app-campo'); });

test('tastiera: il primo Tab mostra "Salta al contenuto", Invio porta il fuoco sulla pagina', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  // pagina appena caricata: il primo Tab parte dall'inizio del documento
  await page.reload();
  await page.locator('app-elenco-ordini').waitFor();
  await page.keyboard.press('Tab');
  const salta = page.getByRole('button', { name: 'Salta al contenuto' });
  await expect(salta).toBeFocused();
  expect((await salta.boundingBox())!.y).toBeGreaterThanOrEqual(0);
  await page.keyboard.press('Enter');
  await expect(page.locator('main#contenuto')).toBeFocused();
  // il Tab successivo resta dentro la pagina, non torna al menu
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(true);
});

test('tastiera: indicatore di fuoco di Bootstrap Italia sui pulsanti, solo da tastiera', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const cerca = page.getByTestId('cerca');
  await cerca.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(cerca).toBeFocused();
  // anello bianco (2px) e nero (5px) di Bootstrap Italia
  await expect(cerca).toHaveCSS('box-shadow', 'rgb(255, 255, 255) 0px 0px 0px 2px, rgb(0, 0, 0) 0px 0px 0px 5px');
  // con il mouse l'anello non c'e'
  await page.mouse.click(5, 5);
  await cerca.click();
  await expect(cerca).toBeFocused();
  await expect(cerca).toHaveCSS('box-shadow', 'none');
});

test('zoom consentito (solo computer: viewport fisso a 1280px) e piede leggibile', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/');
  expect(await page.locator('meta[name=viewport]').getAttribute('content')).toBe('width=1280');
  // piede di Bootstrap Italia: testo bianco su blu scuro
  await expect(page.locator('footer.it-footer .it-footer-small-prints-list')).toHaveCSS('color', 'rgb(255, 255, 255)');
});

/**
 * Passa con Tab gli elementi della pagina (al massimo `passi`) e restituisce quelli che col fuoco non cambiano aspetto
 * (contorno, ombra, bordi, sfondo, colore; per caselle e campi composti anche il contenitore). I campi data hanno piu'
 * parti raggiungibili con Tab: non si confrontano (hanno la riga blu dei campi, come gli altri).
 */
async function senzaFuocoVisibile(page: Page, passi: number): Promise<{ visti: number; senza: string[] }> {
  const visti = new Set<string>();
  const senza: string[] = [];
  for (let i = 0; i < passi; i++) {
    await page.keyboard.press('Tab');
    const r = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body || !el.closest('main')) return null;
      const props = ['outlineStyle', 'outlineWidth', 'outlineColor', 'boxShadow', 'borderBottomColor', 'borderBottomWidth', 'borderTopColor', 'backgroundColor', 'color', 'textDecorationLine'] as const;
      const snap = (e: Element) => { const cs = getComputedStyle(e); return props.map((p) => cs[p]).join('|'); };
      const desc = `${el.tagName.toLowerCase()}[${el.getAttribute('data-testid') ?? el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30)}]`;
      if (el instanceof HTMLInputElement && /date|time/.test(el.type)) return { desc, ok: true };
      const wrap = el.closest('app-spunta, .form-check, label') as HTMLElement | null;
      const con = snap(el) + (wrap ? snap(wrap) : '');
      el.blur();
      const senzaFuoco = snap(el) + (wrap ? snap(wrap) : '');
      el.focus({ preventScroll: true });
      return { desc, ok: con !== senzaFuoco };
    });
    if (!r || visti.has(r.desc)) continue;
    visti.add(r.desc);
    if (!r.ok) senza.push(r.desc);
  }
  return { visti: visti.size, senza };
}

test('tastiera: ogni elemento della pagina cambia aspetto col fuoco (ordine, elenco con filtri avanzati)', async ({ page }) => {
  test.setTimeout(120000);
  await backendOrdine(page, ORDINE_INS);
  await loginAndOpen(page, '/ordine-missione/2');
  await page.getByTestId('destinazione').waitFor();
  const ordine = await senzaFuocoVisibile(page, 60);
  expect(ordine.visti).toBeGreaterThan(30);
  expect(ordine.senza).toEqual([]);

  await page.evaluate(() => (location.hash = '#/elenco-ordini-missione'));
  const elenco = page.locator('app-elenco-ordini');
  await elenco.getByTestId('filtri-avanzati').click();
  await elenco.getByTestId('anno').fill('2026');
  await elenco.getByTestId('cerca').click();
  await page.locator('tr.tabella__riga').first().waitFor();
  await page.locator('#contenuto').focus();
  const lista = await senzaFuocoVisibile(page, 50);
  expect(lista.visti).toBeGreaterThan(20);
  expect(lista.senza).toEqual([]);
});

test('tastiera: fuoco visibile anche nei mezzi di trasporto e nei dettagli delle spese', async ({ page }) => {
  test.setTimeout(90000);
  await backendOrdine(page, ORDINE_INS);
  await apri(page, '/ordine-missione/taxi/2/N');
  await page.locator('app-mezzo-ordine[data-mezzo="taxi"] app-campo').first().waitFor();
  await page.locator('#contenuto').focus();
  const taxi = await senzaFuocoVisibile(page, 30);
  expect(taxi.visti).toBeGreaterThan(1);
  expect(taxi.senza).toEqual([]);

  await page.evaluate(() => (location.hash = '#/ordine-missione/ordine-missione-dettagli/2/N/2026-10-20T08:00:00/2026-10-22T19:00:00'));
  await page.locator('app-ordine-dettagli h2').waitFor();
  await page.locator('#contenuto').focus();
  const dettagli = await senzaFuocoVisibile(page, 30);
  expect(dettagli.visti).toBeGreaterThan(0);
  expect(dettagli.senza).toEqual([]);
});

test('tastiera: il campo con il fuoco non finisce sotto la barra dei pulsanti fissa in fondo', async ({ page }) => {
  test.setTimeout(90000);
  // niente scorrimento animato: la posizione si legge subito
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 700 });
  await backendOrdine(page, ORDINE_INS);
  await loginAndOpen(page, '/ordine-missione/2');
  await page.getByTestId('destinazione').waitFor();
  await page.locator('#contenuto').focus();
  const coperti: string[] = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    const r = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      if (!el.closest('main') || el.closest('.ordine__piede')) return null;
      const b = el.getBoundingClientRect();
      const sopra = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      const ok = !!sopra && (sopra === el || el.contains(sopra) || sopra.contains(el) || !!el.closest('app-spunta')?.contains(sopra));
      return ok ? null : `${el.getAttribute('data-testid') ?? el.tagName} sotto ${sopra?.className ?? 'fuori dallo schermo'}`;
    });
    if (r) coperti.push(r);
  }
  expect(coperti).toEqual([]);
});

test('titolo della finestra per ogni pagina e annuncio del cambio di pagina ai lettori di schermo', async ({ page }) => {
  await backendOrdine(page, ORDINE_INS);
  await loginAndOpen(page, '/');
  await expect(page).toHaveTitle('Home - Missioni');
  const annuncio = page.locator('.cdk-live-announcer-element');
  await page.locator('app-menu a[href="#/faq"]').click();
  await expect(page).toHaveTitle('FAQ - Missioni');
  await expect(annuncio).toHaveText('FAQ');
  await page.evaluate(() => (location.hash = '#/ordine-missione/taxi/2/N'));
  // titolo con i dati caricati dopo l'apertura della pagina
  await expect(page).toHaveTitle('Richiesta taxi per ordine di missione numero 7 del 15/10/2026 - Missioni');
  await expect(annuncio).toHaveText('Richiesta taxi per ordine di missione numero 7 del 15/10/2026');
  await page.evaluate(() => (location.hash = '#/release'));
  await expect(page).toHaveTitle('Note di rilascio - Missioni');
});

test('elenco: il numero dei risultati della ricerca si annuncia ai lettori di schermo', async ({ page }) => {
  await mockBackend(page);
  await loginAndOpen(page, '/elenco-ordini-missione');
  const annuncio = page.locator('.cdk-live-announcer-element');
  // la prima ricerca puo' arrivare mentre si annuncia la pagina appena aperta: si annunciano insieme
  await page.getByTestId('cerca').click();
  await expect(annuncio).toHaveText(/^(Elenco ordini di missione\. )?2 risultati$/);
  await page.route(/\/api\/rest\/ordiniMissione\/list(\?.*)?$/, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.getByTestId('cerca').click();
  await expect(annuncio).toHaveText('Nessun risultato');
});
