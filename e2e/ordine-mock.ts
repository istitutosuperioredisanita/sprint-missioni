import { Page, Route } from '@playwright/test';

import { mockBackend, TEST_ACCOUNT } from './mock-backend';

/** Backend simulato per la pagina dell'ordine di missione (usato da ordine-missione.spec.ts). */

export const json = (route: Route, body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

/** Dipendente come lo restituisce api/current-account (dati SIPER: nome, cognome, struttura, UO). */
export const ACCOUNT = {
  ...TEST_ACCOUNT, nome: 'Mario', cognome: 'Rossi', matricola: '12345', codice_uo: '000123', profilo: 'Ricercatore', livello_profilo: 'III',
  struttura_appartenenza: 'ISS', comune_nascita: 'ROMA', data_nascita: '1975-05-14', comune_residenza: 'ROMA',
};

/** Risposte SIGLA per proxyURL (CdS, UO, CdR, GAE, voci, nazioni, CUP, impegno). */
const SIGLA: Record<string, unknown> = {
  'ConsCdSAction.json': { elements: [{ cd_proprio_unita: '000', ds_unita_organizzativa: 'Sede centrale' }, { cd_proprio_unita: '001', ds_unita_organizzativa: 'Dipartimento' }] },
  'ConsUnitaOrganizzativaAction.json': { elements: [{ cd_unita_organizzativa: '000.123', ds_unita_organizzativa: 'Reparto epidemiologia' }] },
  'ConsCdRAction.json': { elements: [{ cd_centro_responsabilita: '000.123.000', ds_cdr: 'CdR epidemiologia' }] },
  'ConsGAEAction.json': { elements: [{ cd_linea_attivita: 'GAE01', ds_linea_attivita: 'Ricerca corrente' }] },
  'ConsCapitoloAction.json': { elements: [{ cd_elemento_voce: '13.010', ds_elemento_voce: 'Missioni' }, { cd_elemento_voce: '13.020', ds_elemento_voce: 'Missioni estero' }] },
  'ConsNazioneAction.json': { elements: [{ pg_nazione: 1, ds_nazione: 'Belgio' }, { pg_nazione: 2, ds_nazione: 'Francia' }] },
  'ConsProgettiAction.json': { elements: [] },
  'ConsImpegnoGaeAction.json': {
    elements: [{ cdCds: '000', esercizio: 2026, esercizioOriginale: 2026, pgObbligazione: 55, dsObbligazione: 'Impegno missioni', imScadenzaComp: 1000.5, imAssociatoDocAmmComp: 200 }],
  },
};

interface Contesto {
  sigla: { proxyURL: string; body: any }[];
  ordini: { method: string; url: URL; body: any }[];
}

/** Backend simulato con le rotte dell'ordine (registrate dopo mockBackend, quindi con precedenza). */
export async function backendOrdine(page: Page, ordine: Record<string, unknown> | null, extra: Parameters<typeof mockBackend>[1] = {}) {
  const calls = await mockBackend(page, { account: ACCOUNT, ordine, ...extra });
  const ctx: Contesto = { sigla: [], ordini: [] };
  await page.route(/\/api\/proxy\/SIGLA\//, (route) => {
    const url = new URL(route.request().url());
    const proxyURL = url.searchParams.get('proxyURL') ?? '';
    ctx.sigla.push({ proxyURL, body: route.request().method() === 'POST' ? route.request().postDataJSON() : null });
    if (proxyURL.endsWith('/cup')) return json(route, { cup: ['CUP-UNICO'] });
    if (proxyURL.endsWith('/stato')) return json(route, { elements: [{ statoObbligazione: 'DEFINITIVO' }] });
    return json(route, SIGLA[proxyURL] ?? { elements: [] });
  });
  await page.route(/\/api\/rest\/ordineMissione(\/\d+)?(\?.*)?$/, (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    const body = method === 'POST' || method === 'PUT' ? route.request().postDataJSON() : null;
    ctx.ordini.push({ method, url, body });
    if (method === 'POST') return json(route, { ...body, id: 44, anno: 2026, numero: 9, stato: 'INS', statoFlusso: 'INS', decodeStato: 'Inserito' });
    if (method === 'PUT') return json(route, body);
    return route.fulfill({ status: 200, body: '' });
  });
  // terzo per compenso letto al login per i dipendenti con dati SIPER
  await page.route(/\/api\/rest\/terzoPerCompenso(\?.*)?$/, (route) => json(route, { elements: [{ ti_dipendente_altro: 'D' }] }));
  await page.route(/\/api\/rest\/datiIstituto(\?.*)?$/, (route) => json(route, { gestioneRespModulo: 'N' }));
  await page.route(/\/api\/rest\/datiUO(\?.*)?$/, (route) => json(route, { ordine_da_validare: 'N' }));
  return { calls, ctx };
}


export const ORDINE_INS = {
  id: 2, anno: 2026, numero: 7, dataInserimento: '2026-10-15T09:00:00', stato: 'INS', statoFlusso: 'INS', decodeStato: 'Inserito', uid: 'mario.rossi',
  tipoMissione: 'I', priorita: '3', destinazione: 'Milano', oggetto: 'Convegno', cdsSpesa: '000', uoSpesa: '000.123', cdrSpesa: '000.123.000', gae: 'GAE01',
  voce: '13.010', fondi: 'C', esercizioOriginaleObbligazione: 2026, pgObbligazione: 55, dataInizioMissione: '2026-11-20T08:00:00',
  dataFineMissione: '2026-11-20T19:00:00', totaleSpesePresComplessivo: 123.4, utilizzoTaxi: 'S', importoPresunto: 250,
  partenzaDa: 'S',
};
