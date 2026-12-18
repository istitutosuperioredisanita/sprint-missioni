import { expect, Locator, Page, Route } from '@playwright/test';

/** Utente di prova: dipendente con ruolo ROLE_USER, autenticato con login e password (OAuth2). */
export const TEST_ACCOUNT = {
  uid: 'mario.rossi',
  login: 'mario.rossi',
  firstName: 'Mario',
  lastName: 'Rossi',
  email: 'mario.rossi@example.org',
  roles: ['ROLE_USER'],
  codice_fiscale: 'RSSMRA75E14H501X',
};

export const TEST_FAQ = [
  { tipo: 'Ordine di missione', anomalia: 'Come duplico un ordine?', risposta: 'Spunta "Duplica Ordine di Missione".' },
  { tipo: 'Rimborso', anomalia: 'Dove carico le ricevute?', risposta: 'Nella sezione Allegati del rimborso.' },
];

export const TEST_MANUALI = [
  { id: 'man-1', nomeFile: 'Manuale utente.pdf', version: '1.2', date: '2026-10-01T10:00:00' },
];

export const TEST_RELEASE_NOTES = '## VERSIONE 5.0.6 del 01/12/2026\n\n* Nuova pagina **Manuali**';

export const TEST_AUTO = [
  { id: 7, marca: 'Fiat', modello: 'Panda', targa: 'AB123CD', polizzaAssicurativa: 'POL-1', uid: 'mario.rossi' },
];

/** Stato modificabile del backend simulato (patente, auto, utente) per i singoli test. */
export interface MockState {
  account: Record<string, unknown>;
  patente: Record<string, unknown> | null;
  auto: Record<string, unknown>[];
  /** Auto gia' registrate da altri dipendenti, cercate per targa. */
  targhe: Record<string, Record<string, unknown>>;
  bodies: { method: string; path: string; body: unknown }[];
  /** Risultati degli elenchi di ordini e rimborsi. */
  ordini: Record<string, unknown>[];
  rimborsi: Record<string, unknown>[];
  /** Richieste con la query string (per verificare i filtri e i parametri inviati). */
  urls: URL[];
  /** Annullamenti salvati, per tipo ('ordine' | 'rimborso') e id. */
  annullamenti: Record<string, Record<string, unknown>>;
  /** Mandato dell'anticipo restituito per qualunque ordine (null: nessun anticipo). */
  anticipo: Record<string, unknown> | null;
  /** Elenchi listToValidate della home, per fonte. */
  home: Partial<Record<'annullamentiOrdini' | 'ordini' | 'rimborsi' | 'annullamentiRimborsi', Record<string, unknown>[]>>;
  /** Messaggio dell'amministratore (api/rest/config/message). */
  messaggio: string;
  /** Richieste di taxi, auto a noleggio e auto propria dell'ordine, con i loro spostamenti. */
  mezzi: Partial<Record<'taxi' | 'autoNoleggio' | 'autoPropria', Record<string, unknown> | null>>;
  spostamenti: Partial<Record<'taxi' | 'autoNoleggio' | 'autoPropria', Record<string, unknown>[]>>;
  /** Allegati restituiti da qualunque viewAttachments delle richieste dell'ordine. */
  allegatiOrdine: Record<string, unknown>[];
  /** Ordine e rimborso di getById (null: TEST_ORDINE / TEST_RIMBORSO). */
  ordine: Record<string, unknown> | null;
  rimborso: Record<string, unknown> | null;
  /** Dettagli di spesa dell'ordine e del rimborso. */
  dettagli: { ordine: Record<string, unknown>[]; rimborso: Record<string, unknown>[] };
  /** Impegni del rimborso (api/rest/rimborsoMissione/impegno/getImpegni). */
  impegni: Record<string, unknown>[];
  /** Allegati dei dettagli di spesa del rimborso, per id del dettaglio. */
  allegatiDettagli: Record<string, Record<string, unknown>[]>;
  /** Chiamate che modificano dati arrivate senza X-Requested-With (il backend le respinge con 401). */
  senzaIntestazione: string[];
}

/** Rimborso restituito da api/rest/rimborsoMissione/getById. */
export const TEST_RIMBORSO = {
  id: 31, anno: 2026, numero: 12, dataInserimento: '2026-11-25T09:00:00', stato: 'INS', uid: 'mario.rossi', destinazione: 'Parigi',
  nazione: 1, trattamento: 'R', inquadramento: 52, dataInizioMissione: '2026-11-20T08:00:00', dataFineMissione: '2026-11-22T19:00:00',
};

/** Ordine restituito da api/rest/ordineMissione/getById. */
export const TEST_ORDINE = { id: 2, anno: 2026, numero: 7, dataInserimento: '2026-10-15T09:00:00', stato: 'INS', uid: 'mario.rossi', destinazione: 'Bruxelles' };

export const TEST_ORDINI = [
  { id: 1, anno: 2026, numero: 12, dataInserimento: '2026-11-03T09:00:00', uid: 'mario.rossi', uoRich: '000.000', stato: 'INS', decodeStato: 'Inserito', destinazione: 'Milano', oggetto: 'Convegno sulla sanita pubblica', richiestaAnticipo: 'N', dataInizioMissione: '2026-11-20T08:00:00', dataFineMissione: '2026-11-21T19:00:00' },
  { id: 2, anno: 2026, numero: 7, dataInserimento: '2026-10-15T09:00:00', uid: 'mario.rossi', uoRich: '000.000', stato: 'DEF', decodeStato: 'Definitivo', destinazione: 'Bruxelles', oggetto: 'Riunione progetto europeo', richiestaAnticipo: 'S', dataInizioMissione: '2026-10-28T07:30:00', dataFineMissione: '2026-10-30T21:00:00' },
];

export const TEST_RIMBORSI = [
  { id: 31, anno: 2026, numero: 4, dataInserimento: '2026-11-05T09:00:00', uid: 'mario.rossi', uoRich: '000.000', stato: 'INS', decodeStato: 'Inserito', destinazione: 'Bruxelles', oggetto: 'Riunione progetto europeo', dataInizioMissione: '2026-10-28T07:30:00', dataFineMissione: '2026-10-30T21:00:00', ordineMissione: { anno: 2026, numero: 7 } },
];

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

export const TEST_TOKEN = 'test-token';
/** Nome del cookie HttpOnly con il token (TokenCookie.NOME nel backend). */
export const COOKIE_TOKEN = 'missioni_token';
/**
 * Simula il backend Spring: login OAuth2 (oauth/token) e dati dell'utente TEST_ACCOUNT,
 * FAQ con TEST_FAQ e una risposta vuota per tutte le altre chiamate api/.
 * Registra le richieste ricevute in `calls`.
 */
export async function mockBackend(page: Page, overrides: Partial<MockState> = {}) {
  const calls: string[] = [];
  const state: MockState = {
    account: TEST_ACCOUNT,
    patente: null,
    auto: structuredClone(TEST_AUTO),
    targhe: {},
    bodies: [],
    ordini: structuredClone(TEST_ORDINI),
    rimborsi: structuredClone(TEST_RIMBORSI),
    urls: [],
    annullamenti: {},
    anticipo: null,
    home: {},
    messaggio: '',
    mezzi: {},
    spostamenti: {},
    allegatiOrdine: [],
    ordine: null,
    rimborso: null,
    dettagli: { ordine: [], rimborso: [] },
    impegni: [],
    allegatiDettagli: {},
    senzaIntestazione: [],
    ...overrides,
  };

  await page.route(/\/(api|oauth|sso)\//, (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    calls.push(`${route.request().method()} ${path}`);
    state.urls.push(url);
    if (path.endsWith('/oauth/token')) {
      // come il backend (TokenCookie): il token arriva anche nel cookie HttpOnly, che il frontend non legge
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Set-Cookie': `${COOKIE_TOKEN}=${TEST_TOKEN}; Path=/; HttpOnly; SameSite=Strict` },
        body: JSON.stringify({ access_token: TEST_TOKEN, token_type: 'bearer', expires_in: 3600 }),
      });
    }
    if (path.endsWith('/api/logout')) {
      return route.fulfill({ status: 204, headers: { 'Set-Cookie': `${COOKIE_TOKEN}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict` } });
    }
    // come JWTFilter: per le chiamate che modificano dati il cookie vale solo con X-Requested-With (protezione CSRF)
    if (route.request().method() !== 'GET' && !route.request().headers()['x-requested-with']) {
      state.senzaIntestazione.push(`${route.request().method()} ${path}`);
      return json(route, { error: 'Unauthorized' }, 401);
    }
    if (path.endsWith('/api/profile/info')) return json(route, { keycloakEnabled: false, activeProfiles: ['dev'] });
    if (path.endsWith('/api/rest/ldap/account/token')) return json(route, { uid: TEST_ACCOUNT.uid });
    if (path.endsWith('/api/current-account')) return json(route, state.account);
    const method = route.request().method();
    // come Spring Boot 3: un indirizzo con la barra finale non corrisponde all'endpoint senza barra (solo il proxy,
    // ProxyResource, e' mappato anche con la barra: "api/proxy/{app}/")
    if (path.endsWith('/') && !path.startsWith('/api/proxy/')) return json(route, { status: 404, error: 'Not Found', path }, 404);
    if (method !== 'GET') {
      let body: unknown = null;
      try {
        body = route.request().postDataJSON();
      } catch {
        body = route.request().postData();
      }
      state.bodies.push({ method, path, body });
    }
    if (path.endsWith('/api/rest/manual')) return json(route, method === 'DELETE' ? [] : TEST_MANUALI);
    if (path.endsWith('/api/rest/public/manual/upload')) return json(route, [...TEST_MANUALI, { id: 'man-2', nomeFile: 'nuovo.pdf' }]);
    if (path.endsWith('/api/rest/config/releaseNotes')) return route.fulfill({ status: 200, contentType: 'text/plain', body: TEST_RELEASE_NOTES });
    if (path.endsWith('/api/rest/datiPatente')) {
      if (method === 'POST') {
        state.patente = { ...(route.request().postDataJSON() as object), id: 11 };
        return route.fulfill({ status: 200, body: '' });
      }
      return state.patente ? json(route, state.patente) : route.fulfill({ status: 200, body: '' });
    }
    if (/\/api\/rest\/datiPatente\/\d+$/.test(path)) {
      state.patente = null;
      return route.fulfill({ status: 200, body: '' });
    }
    const targa = /\/api\/rest\/autoPropria\/targa\/(.+)$/.exec(path);
    if (targa) return json(route, state.targhe[decodeURIComponent(targa[1])] ?? {});
    if (path.endsWith('/api/rest/autoPropria')) {
      if (method === 'GET') return json(route, state.auto);
      const auto = route.request().postDataJSON() as Record<string, unknown>;
      if (auto.targa === 'ZZ999ZZ') return json(route, { isFromApplication: true, message: 'La targa indicata risulta già inserita per questo dipendente.' }, 400);
      return json(route, method === 'POST' ? { ...auto, id: 99 } : auto);
    }
    if (/\/api\/rest\/autoPropria\/\d+$/.test(path)) return route.fulfill({ status: 200, body: '' });
    if (/\/api\/rest\/ordiniMissione\/(list|listToFinal|listDa\w+)$/.test(path)) return json(route, state.ordini);
    if (/\/api\/rest\/(rimborsoMissione\/list|rimborsiMissione\/listDa\w+)$/.test(path)) return json(route, state.rimborsi);
    if (/\/api\/rest\/public\/print(Ordine|Rimborso)Missione$/.test(path)) {
      return route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'Content-Disposition': 'attachment; filename="stampa.pdf"' }, body: Buffer.from('%PDF-1.4') });
    }
    if (path.endsWith('/api/rest/rimborsoMissione/listToBeDeleted')) return json(route, state.rimborsi);
    if (path.endsWith('/api/rest/ordineMissione/getById')) return json(route, state.ordine ?? TEST_ORDINE);
    if (path.endsWith('/api/rest/rimborsoMissione/getById')) return json(route, state.rimborso ?? TEST_RIMBORSO);
    if (path.endsWith('/api/rest/rimborsoMissione/impegno/getImpegni')) return json(route, state.impegni);
    const dettaglio = /\/api\/rest\/(ordine|rimborso)Missione\/dettagli\/(get|create|modify|viewAttachments\/\d+|\d+)$/.exec(path);
    if (dettaglio) {
      const tipo = dettaglio[1] as 'ordine' | 'rimborso';
      const op = dettaglio[2];
      const lista = state.dettagli[tipo];
      if (op === 'get') return json(route, lista);
      if (op.startsWith('viewAttachments')) return json(route, state.allegatiDettagli[op.split('/')[1]] ?? []);
      if (op === 'create') {
        const nuovo: Record<string, unknown> = { ...(route.request().postDataJSON() as Record<string, unknown>), id: 700 + lista.length };
        delete nuovo['ordineMissione'];
        delete nuovo['rimborsoMissione'];
        lista.push(nuovo);
        return json(route, nuovo);
      }
      if (op === 'modify') return json(route, route.request().postDataJSON());
      state.dettagli[tipo] = lista.filter((d) => String(d.id) !== op);
      return route.fulfill({ status: 200, body: '' });
    }
    if (path.endsWith('/api/rest/deleteAttachment')) return route.fulfill({ status: 200, body: '' });
    if (path.endsWith('/api/rest/public/rimborsoMissione/dettaglio/uploadAllegati')) {
      return json(route, { id: 'all-d', nomeFile: 'scontrino.pdf', idMissione: Number(url.searchParams.get('idDettaglioRimborso')) });
    }
    const mezzo = /\/api\/rest\/ordineMissione\/(taxi|autoNoleggio|autoPropria)\/(get|getSpostamenti|create|modify|createSpostamento|modifySpostamento|viewAttachments\/\d+|spostamenti\/\d+|\d+)$/.exec(path);
    if (mezzo) {
      const tipo = mezzo[1] as 'taxi';
      const op = mezzo[2];
      const body = method === 'GET' || method === 'DELETE' ? null : (route.request().postDataJSON() as Record<string, unknown>);
      const lista = (state.spostamenti[tipo] ??= []);
      if (op === 'get') return json(route, state.mezzi[tipo] ?? {});
      if (op === 'getSpostamenti') return json(route, lista);
      if (op === 'create') return json(route, (state.mezzi[tipo] = { ...body, id: 900 }));
      if (op === 'modify') {
        state.mezzi[tipo] = body;
        return json(route, {});
      }
      if (op === 'createSpostamento') {
        const nuovo = { id: 950 + lista.length, percorsoDa: body!.percorsoDa, percorsoA: body!.percorsoA };
        lista.push(nuovo);
        return json(route, nuovo);
      }
      if (op === 'modifySpostamento') return json(route, {});
      if (op.startsWith('viewAttachments')) return json(route, state.allegatiOrdine);
      if (op.startsWith('spostamenti/')) {
        state.spostamenti[tipo] = lista.filter((x) => String(x.id) !== op.split('/')[1]);
        return route.fulfill({ status: 200, body: '' });
      }
      state.mezzi[tipo] = null;
      return route.fulfill({ status: 200, body: '' });
    }
    // allegati dell'ordine e del rimborso (pagina del documento e anteprima negli elenchi)
    if (/\/api\/rest\/(ordine|rimborso)Missione\/viewAttachments\/\d+$/.test(path)) return json(route, state.allegatiOrdine);
    const anticipo = /\/api\/rest\/ordineMissione\/anticipo\/(create|modify|viewAttachments\/\d+|\d+)$/.exec(path);
    if (anticipo) {
      if (anticipo[1] === 'create') return json(route, (state.anticipo = { ...(route.request().postDataJSON() as object), id: 77 }));
      if (anticipo[1] === 'modify') return json(route, (state.anticipo = route.request().postDataJSON() as Record<string, unknown>));
      if (anticipo[1].startsWith('viewAttachments')) return json(route, state.allegatiOrdine);
      state.anticipo = null;
      return route.fulfill({ status: 200, body: '' });
    }
    if (path.endsWith('/api/rest/ordine/deleteAttachment')) return route.fulfill({ status: 200, body: '' });
    const upload = /\/api\/rest\/public\/ordineMissione\/(taxi|autoNoleggio|anticipo)\/uploadAllegati$/.exec(path);
    if (upload) {
      const id = Number(url.searchParams.get({ taxi: 'idTaxi', autoNoleggio: 'idAutoNoleggio', anticipo: 'idAnticipo' }[upload[1]]!));
      return json(route, { id: 'all-9', nomeFile: 'ricevuta.pdf', idMissione: id });
    }
    if (path.endsWith('/api/rest/ordineMissione/anticipo/get')) return json(route, state.anticipo ?? {});
    const annullamento = /\/api\/rest\/annullamento(Ordine|Rimborso)Missione(?:\/(getById|\d+))?$/.exec(path);
    if (annullamento) {
      const tipo = annullamento[1] === 'Ordine' ? 'ordine' : 'rimborso';
      const key = (id: unknown) => `${tipo}-${id}`;
      if (annullamento[2] === 'getById') return json(route, state.annullamenti[key(url.searchParams.get('id'))] ?? null);
      if (method === 'DELETE') {
        delete state.annullamenti[key(annullamento[2])];
        return route.fulfill({ status: 200, body: '' });
      }
      const body = route.request().postDataJSON() as Record<string, unknown>;
      const saved = method === 'POST' ? { ...body, id: 501, anno: 2026, numero: 3, stato: 'INS', decodeStato: 'Inserito', statoFlusso: 'INS' } : body;
      state.annullamenti[key(saved.id)] = saved;
      return json(route, saved);
    }
    if (/\/api\/rest\/annullamentoRimborsoMissione\/viewAttachments\/\d+$/.test(path)) return json(route, []);
    if (/\/api\/rest\/annullamentoRimborsoMissione\/deleteAttachment\//.test(path)) return json(route, {});
    if (path.endsWith('/api/rest/public/annullamentoRimborsoMissione/uploadAllegati')) return json(route, { id: 'all-1', nomeFile: 'giustificativo.pdf' });
    const home = /\/api\/rest\/(annullamentoOrdineMissione|ordiniMissione|rimborsoMissione|annullamentoRimborsoMissione)\/listToValidate$/.exec(path);
    if (home) {
      const fonte = ({ annullamentoOrdineMissione: 'annullamentiOrdini', ordiniMissione: 'ordini', rimborsoMissione: 'rimborsi', annullamentoRimborsoMissione: 'annullamentiRimborsi' } as const)[home[1] as 'ordiniMissione'];
      return json(route, state.home[fonte] ?? []);
    }
    if (path.endsWith('/api/rest/config/message') && method === 'GET') return route.fulfill({ status: 200, contentType: 'text/plain', body: state.messaggio });
    if (path.endsWith('/api/rest/config/message') && method === 'POST') {
      state.messaggio = route.request().postData() ?? '';
      return route.fulfill({ status: 200, contentType: 'application/json', body: '' });
    }
    if (path.endsWith('/api/rest/config/faq')) return json(route, TEST_FAQ);
    if (path.endsWith('/api/rest/date/today')) return json(route, new Date().toISOString().slice(0, 10));
    if (route.request().method() === 'GET' && /elenco|list|history|find/i.test(path)) return json(route, []);
    return json(route, {});
  });
  return Object.assign(calls, { state });
}

/**
 * Apre una rotta come farebbe un utente: l'applicazione lo manda al login,
 * l'utente inserisce le credenziali e viene riportato alla rotta richiesta.
 * (Il token non sopravvive al ricaricamento: viene cancellato a ogni avvio.)
 */
/**
 * Esito positivo di un'operazione: notifica (snackbar) con il testo atteso, che non blocca la pagina.
 * Si chiude con "Chiudi" (altrimenti sparisce da sola dopo 6 secondi).
 */
export async function chiudiNotifica(page: Page, testo: RegExp | string) {
  const notifica = page.getByTestId('notifica');
  await expect(notifica.getByTestId('testo-notifica')).toContainText(testo);
  await notifica.getByTestId('chiudi-notifica').click();
  await expect(page.getByTestId('notifica')).toHaveCount(0);
}

export async function loginAndOpen(page: Page, route: string, landing = route) {
  await page.goto(`/#${route}`);
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('#/login');
  await page.locator('#username').fill('mario.rossi');
  await page.locator('#password').fill('password');
  await page.locator('button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#${landing}`);
}

/**
 * Sceglie una voce in un campo di scelta: select nativa di Bootstrap Italia (si sceglie l'opzione con quel testo)
 * oppure campo con suggerimenti (combobox: si apre l'elenco e si clicca la voce).
 */
export async function scegli(campo: Locator, voce: string | RegExp) {
  await expect(campo).toBeVisible();
  if ((await campo.evaluate((e) => e.tagName)) === 'SELECT') {
    const opzioni = campo.locator('option', { hasText: voce });
    await expect(opzioni.first()).toBeAttached();
    const testi = (await opzioni.allTextContents()).map((t) => t.trim());
    const etichetta = typeof voce === 'string' ? (testi.find((t) => t === voce) ?? testi[0]) : testi[0];
    await campo.selectOption({ label: etichetta });
  } else {
    await campo.click();
    await campo.page().getByRole('listbox').getByRole('option', { name: voce }).click();
  }
}

/** Voci dell'elenco dei suggerimenti aperto (combobox). */
export function suggerimenti(page: Page) {
  return page.getByRole('listbox').getByRole('option');
}
