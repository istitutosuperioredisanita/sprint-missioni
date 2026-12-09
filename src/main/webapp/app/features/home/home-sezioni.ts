import { STATI_LAVORO, StatoLavoro } from '../../shared/stato-documento/stato-documento';
import { AnnullamentoHome, DocumentoHome } from './home.service';

/** Tipo di documento: decide il colore del riquadro (classi color-tipo-*). */
export type TipoSezione = 'ordine' | 'rimborso' | 'annullamento-ordine' | 'annullamento-rimborso';

/** Elenco restituito dal backend da cui la sezione prende le righe. */
export type Fonte = 'annullamentiOrdini' | 'ordini' | 'rimborsi' | 'annullamentiRimborsi';

/** Flag calcolati dagli elenchi (esistonoOrdiniRespinti, esistonoRimborsiDaApprovare, ...). */
export type Flags = Record<string, boolean>;

export interface ColonnaHome {
  id: string;
  header: string;
  value: (r: AnnullamentoHome) => unknown;
  tipo?: 'data' | 'dataOra' | 'statoFlusso' | 'statoLavoro';
  /** Per le colonne 'statoLavoro': stato fisso della sezione (uguale per tutte le righe). */
  statoLavoro?: StatoLavoro;
  align?: 'left' | 'center' | 'right';
  /** Colonna mostrata solo all'utente che opera per conto della UO (userSpecial). */
  soloSpeciale?: boolean;
}

export interface SezioneHome {
  id: string;
  /** Flag che mostra il riquadro. */
  flag: string;
  titolo: string;
  tipo: TipoSezione;
  fonte: Fonte;
  /** Valore di statoFlussoRitornoHome delle righe (filter: {statoFlussoRitornoHome: ...}); assente = tutte. */
  filtro?: string;
  /** Pagina aperta dal clic sulla riga. */
  apri: (r: AnnullamentoHome) => string;
  /** Riquadri che chiedono un'azione all'utente: evidenziati nel riepilogo. */
  azione?: boolean;
  colonne: ColonnaHome[];
}

// --- Colonne delle tabelle dei riquadri ---

type Doc = (r: AnnullamentoHome) => DocumentoHome | undefined;
const riga: Doc = (r) => r;
const ordineDi: Doc = (r) => r.ordineMissione;
const rimborsoDi: Doc = (r) => r.rimborsoMissione;

const anno = (d: Doc): ColonnaHome => ({ id: 'anno', header: 'missione.form.anno', value: (r) => d(r)?.anno, align: 'center' });
const numero = (d: Doc): ColonnaHome => ({ id: 'numero', header: 'missione.form.numero', value: (r) => d(r)?.numero, align: 'right' });
const data = (d: Doc): ColonnaHome => ({ id: 'data', header: 'missione.form.data', value: (r) => d(r)?.dataInserimento, tipo: 'data', align: 'center' });
const utente = (d: Doc, soloSpeciale = true): ColonnaHome => ({ id: 'uid', header: 'main.userid', value: (r) => d(r)?.uid, soloSpeciale });
const uo = (d: Doc): ColonnaHome => ({ id: 'uo', header: 'missione.form.uo', value: (r) => d(r)?.uoRich, soloSpeciale: true });
const stato = (d: Doc): ColonnaHome => ({ id: 'stato', header: 'missione.form.stato', value: (r) => d(r)?.decodeStatoFlusso, tipo: 'statoFlusso', align: 'center' });
/** Stato dei documenti da lavorare: dipende dal riquadro, non dal testo del server. */
const statoLavoro = (s: StatoLavoro): ColonnaHome => ({
  id: 'stato', header: 'missione.form.stato', value: () => s.testo, tipo: 'statoLavoro', statoLavoro: s, align: 'center',
});
const nonInviato = statoLavoro(STATI_LAVORO.nonInviato);
const confermato = statoLavoro(STATI_LAVORO.confermato);
const inviato = statoLavoro(STATI_LAVORO.inviato);
const commento = (d: Doc): ColonnaHome => ({ id: 'commento', header: 'main.comment', value: (r) => d(r)?.commentFlows });
const respGruppo: ColonnaHome = { id: 'respGruppo', header: 'ordine-missione.form.responsabile-gruppo', value: (r) => r.responsabileGruppo };
const destinazione = (d: Doc): ColonnaHome => ({ id: 'destinazione', header: 'missione.form.destinazione', value: (r) => d(r)?.destinazione });
const oggetto = (d: Doc): ColonnaHome => ({ id: 'oggetto', header: 'missione.form.oggetto', value: (r) => d(r)?.oggetto });
const periodo = (d: Doc, p: 'ordine-missione' | 'rimborso-missione'): ColonnaHome[] => [
  { id: 'inizio', header: `${p}.form.data-inizio`, value: (r) => d(r)?.dataInizioMissione, tipo: 'dataOra', align: 'center' },
  { id: 'fine', header: `${p}.form.data-fine`, value: (r) => d(r)?.dataFineMissione, tipo: 'dataOra', align: 'center' },
];
const intestazione = (d: Doc): ColonnaHome[] => [anno(d), numero(d), data(d)];

const O = 'ordine-missione' as const;
const R = 'rimborso-missione' as const;

// --- Navigazione al clic sulla riga ---
const ordine = (r: AnnullamentoHome) => `/ordine-missione/${r.id}`;
const ordineValidazione = (r: AnnullamentoHome) => `/ordine-missione/${r.id}/S`;
const ordineDaRendereDefinitivo = (r: AnnullamentoHome) => `/ordine-missione/${r.id}/D`;
const rimborso = (r: AnnullamentoHome) => `/rimborso-missione/${r.id}`;
const rimborsoValidazione = (r: AnnullamentoHome) => `/rimborso-missione/${r.id}/S`;
const annOrdine = (r: AnnullamentoHome) => `/annullamento-ordine-missione/${r.id}`;
const annOrdineValidazione = (r: AnnullamentoHome) => `/annullamento-ordine-missione/${r.id}/S`;
const annRimborso = (r: AnnullamentoHome) => `/annullamento-rimborso-missione/${r.id}`;

/** Riquadri della home, nell'ordine di visualizzazione. */
export const SEZIONI: SezioneHome[] = [
  {
    id: 'annullamenti-respinti', flag: 'esistonoAnnullamentiRespinti', titolo: 'main.subtitle_ko', tipo: 'annullamento-ordine',
    fonte: 'annullamentiOrdini', filtro: 'R', apri: annOrdine, azione: true,
    colonne: [...intestazione(ordineDi), utente(ordineDi), uo(ordineDi), stato(riga), commento(riga), destinazione(ordineDi), oggetto(ordineDi), ...periodo(ordineDi, O)],
  },
  {
    id: 'ordini-respinti', flag: 'esistonoOrdiniRespinti', titolo: 'main.subtitle_ko', tipo: 'ordine',
    fonte: 'ordini', filtro: 'R', apri: ordine, azione: true,
    colonne: [...intestazione(riga), utente(riga), uo(riga), stato(riga), commento(riga), destinazione(riga), oggetto(riga), ...periodo(riga, O)],
  },
  {
    id: 'rimborsi-respinti', flag: 'esistonoRimborsiRespinti', titolo: 'main.subtitle_ko_rimborso', tipo: 'rimborso',
    fonte: 'rimborsi', filtro: 'R', apri: rimborso, azione: true,
    colonne: [...intestazione(riga), utente(riga), uo(riga), stato(riga), commento(riga), destinazione(riga), oggetto(riga), ...periodo(riga, R)],
  },
  {
    id: 'responsabile-gruppo', flag: 'esistonoOrdiniResponsabileGruppo', titolo: 'main.subtitle_resp_gruppo', tipo: 'ordine',
    fonte: 'ordini', filtro: 'M', apri: ordine, azione: true,
    colonne: [...intestazione(riga), utente(riga, false), uo(riga), respGruppo, destinazione(riga), oggetto(riga), ...periodo(riga, O)],
  },
  {
    id: 'annullamenti-approvati', flag: 'esistonoAnnullamentiApprovati', titolo: 'main.subtitle_approvato_annullamento', tipo: 'annullamento-ordine',
    fonte: 'annullamentiOrdini', filtro: 'A', apri: annOrdine,
    colonne: [...intestazione(ordineDi), stato(riga), utente(ordineDi), commento(ordineDi), destinazione(ordineDi), oggetto(ordineDi), ...periodo(ordineDi, O)],
  },
  {
    id: 'ordini-approvati', flag: 'esistonoOrdiniApprovati', titolo: 'main.subtitle_approvato', tipo: 'ordine',
    fonte: 'ordini', filtro: 'A', apri: ordine,
    colonne: [...intestazione(riga), stato(riga), utente(riga), commento(riga), destinazione(riga), oggetto(riga), ...periodo(riga, O)],
  },
  {
    id: 'rimborsi-approvati', flag: 'esistonoRimborsiApprovati', titolo: 'main.subtitle_approvato_rimborso', tipo: 'rimborso',
    fonte: 'rimborsi', filtro: 'A', apri: rimborso,
    colonne: [...intestazione(riga), stato(riga), utente(riga), commento(riga), destinazione(riga), oggetto(riga), ...periodo(riga, R)],
  },
  {
    id: 'ordini-annullati', flag: 'esistonoOrdiniAnnullati', titolo: 'main.subtitle_annullato', tipo: 'ordine',
    fonte: 'ordini', filtro: 'N', apri: ordine,
    colonne: [...intestazione(riga), stato(riga), utente(riga), commento(riga), destinazione(riga), oggetto(riga), ...periodo(riga, O)],
  },
  {
    id: 'rimborsi-annullati', flag: 'esistonoRimborsiAnnullati', titolo: 'main.subtitle_annullato_rimborso', tipo: 'rimborso',
    fonte: 'rimborsi', filtro: 'N', apri: rimborso,
    colonne: [...intestazione(riga), stato(riga), utente(riga), commento(riga), destinazione(riga), oggetto(riga), ...periodo(riga, R)],
  },
  {
    id: 'ordini-da-validare', flag: 'esistonoOrdiniDaValidare', titolo: 'main.subtitle_da_validare', tipo: 'ordine',
    fonte: 'ordini', filtro: 'V', apri: ordineValidazione, azione: true,
    colonne: [...intestazione(riga), utente(riga), uo(riga), confermato, destinazione(riga), oggetto(riga), ...periodo(riga, O)],
  },
  {
    id: 'annullamenti-da-validare', flag: 'esistonoAnnullamentiDaValidare', titolo: 'main.subtitle_da_validare_annullamenti', tipo: 'annullamento-ordine',
    fonte: 'annullamentiOrdini', filtro: 'V', apri: annOrdineValidazione, azione: true,
    colonne: [...intestazione(ordineDi), utente(ordineDi), uo(ordineDi), confermato, destinazione(ordineDi), oggetto(ordineDi), ...periodo(ordineDi, O)],
  },
  {
    id: 'rimborsi-da-validare', flag: 'esistonoRimborsiDaValidare', titolo: 'main.subtitle_da_validare_rimborso', tipo: 'rimborso',
    fonte: 'rimborsi', filtro: 'V', apri: rimborsoValidazione, azione: true,
    colonne: [...intestazione(riga), utente(riga), uo(riga), confermato, destinazione(riga), oggetto(riga), ...periodo(riga, R)],
  },
  {
    id: 'rimborsi-validazione-amm', flag: 'esistonoRimborsiAllaValidazioneAmm', titolo: 'main.subtitle_da_validare_rimborso_amm', tipo: 'rimborso',
    fonte: 'rimborsi', filtro: 'VA', apri: rimborsoValidazione,
    colonne: [...intestazione(riga), utente(riga), uo(riga), destinazione(riga), oggetto(riga), ...periodo(riga, R)],
  },
  {
    id: 'annullamenti-da-confermare', flag: 'esistonoAnnullamentiDaConfermare', titolo: 'main.subtitle_da_confermare_annullamenti', tipo: 'annullamento-ordine',
    fonte: 'annullamentiOrdini', filtro: 'C', apri: annOrdine, azione: true,
    colonne: [...intestazione(ordineDi), utente(ordineDi), uo(ordineDi), nonInviato, destinazione(ordineDi), oggetto(ordineDi), ...periodo(ordineDi, O)],
  },
  {
    id: 'annullamenti-rimborsi-da-confermare', flag: 'esistonoAnnullamentiRimborsiDaConfermare', titolo: 'main.subtitle_da_confermare_annullamenti_rimborsi',
    tipo: 'annullamento-rimborso', fonte: 'annullamentiRimborsi', apri: annRimborso, azione: true,
    colonne: [...intestazione(rimborsoDi), utente(rimborsoDi), uo(rimborsoDi), nonInviato, destinazione(rimborsoDi), oggetto(rimborsoDi), ...periodo(rimborsoDi, O)],
  },
  {
    id: 'ordini-da-confermare', flag: 'esistonoOrdiniDaConfermare', titolo: 'main.subtitle_da_confermare', tipo: 'ordine',
    fonte: 'ordini', filtro: 'C', apri: ordine, azione: true,
    colonne: [...intestazione(riga), utente(riga), uo(riga), nonInviato, destinazione(riga), oggetto(riga), ...periodo(riga, O)],
  },
  {
    id: 'rimborsi-da-confermare', flag: 'esistonoRimborsiDaConfermare', titolo: 'main.subtitle_da_confermare_rimborso', tipo: 'rimborso',
    fonte: 'rimborsi', filtro: 'C', apri: rimborso, azione: true,
    colonne: [...intestazione(riga), utente(riga), uo(riga), nonInviato, destinazione(riga), oggetto(riga), ...periodo(riga, R)],
  },
  {
    id: 'annullamenti-da-approvare', flag: 'esistonoAnnullamentiDaApprovare', titolo: 'main.subtitle_da_approvare_annullamenti', tipo: 'annullamento-ordine',
    fonte: 'annullamentiOrdini', filtro: 'D', apri: annOrdine, azione: true,
    colonne: [...intestazione(ordineDi), utente(ordineDi), uo(ordineDi), inviato, destinazione(ordineDi), oggetto(ordineDi), ...periodo(ordineDi, O)],
  },
  {
    id: 'ordini-da-approvare', flag: 'esistonoOrdiniDaApprovare', titolo: 'main.subtitle_da_approvare', tipo: 'ordine',
    fonte: 'ordini', filtro: 'D', apri: ordine, azione: true,
    colonne: [...intestazione(riga), utente(riga), uo(riga), inviato, destinazione(riga), oggetto(riga), ...periodo(riga, O)],
  },
  {
    id: 'rimborsi-da-approvare', flag: 'esistonoRimborsiDaApprovare', titolo: 'main.subtitle_da_approvare_rimborso', tipo: 'rimborso',
    fonte: 'rimborsi', filtro: 'D', apri: rimborso, azione: true,
    colonne: [...intestazione(riga), utente(riga), uo(riga), inviato, destinazione(riga), oggetto(riga), ...periodo(riga, R)],
  },
  {
    id: 'ordini-da-rendere-definitivi', flag: 'esistonoOrdiniDaRendereDefinitivi', titolo: 'main.subtitle_da_rendere_definitivi', tipo: 'ordine',
    fonte: 'ordini', filtro: 'F', apri: ordineDaRendereDefinitivo, azione: true,
    colonne: [...intestazione(riga), utente(riga), stato(riga), destinazione(riga), oggetto(riga), ...periodo(riga, O)],
  },
];

// --- Flag calcolati da statoFlussoRitornoHome ---

function flagDa(lista: DocumentoHome[] | null | undefined, mappa: Record<string, string>): Flags {
  const flags: Flags = Object.fromEntries(Object.values(mappa).map((f) => [f, false]));
  for (const r of lista ?? []) {
    const f = mappa[r.statoFlussoRitornoHome ?? ''];
    if (f) flags[f] = true;
  }
  return flags;
}

export const flagAnnullamentiOrdini = (l: AnnullamentoHome[] | null | undefined): Flags =>
  flagDa(l, {
    D: 'esistonoAnnullamentiDaApprovare',
    R: 'esistonoAnnullamentiRespinti',
    C: 'esistonoAnnullamentiDaConfermare',
    A: 'esistonoAnnullamentiApprovati',
    V: 'esistonoAnnullamentiDaValidare',
  });

export const flagOrdini = (l: DocumentoHome[] | null | undefined): Flags =>
  flagDa(l, {
    D: 'esistonoOrdiniDaApprovare',
    R: 'esistonoOrdiniRespinti',
    C: 'esistonoOrdiniDaConfermare',
    A: 'esistonoOrdiniApprovati',
    N: 'esistonoOrdiniAnnullati',
    V: 'esistonoOrdiniDaValidare',
    F: 'esistonoOrdiniDaRendereDefinitivi',
    M: 'esistonoOrdiniResponsabileGruppo',
  });

export const flagRimborsi = (l: DocumentoHome[] | null | undefined): Flags =>
  flagDa(l, {
    D: 'esistonoRimborsiDaApprovare',
    R: 'esistonoRimborsiRespinti',
    C: 'esistonoRimborsiDaConfermare',
    A: 'esistonoRimborsiApprovati',
    N: 'esistonoRimborsiAnnullati',
    V: 'esistonoRimborsiDaValidare',
    VA: 'esistonoRimborsiAllaValidazioneAmm',
  });

/** Qualunque annullamento di rimborso restituito va confermato. */
export const flagAnnullamentiRimborsi = (l: AnnullamentoHome[] | null | undefined): Flags => ({
  esistonoAnnullamentiRimborsiDaConfermare: !!l?.length,
});
