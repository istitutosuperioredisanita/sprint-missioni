/**
 * Aspetto degli stati di ordini, rimborsi e annullamenti (codici di Costanti.java del backend):
 * tono del colore, icona Material e passo raggiunto nel percorso del documento.
 * Solo presentazione: le regole sugli stati restano nelle pagine.
 */
/** Colori: neutro grigio (inserito, non inviato), confermato blu, attesa giallo (in firma), ok verde, errore rosso. */
export type TonoStato = 'confermato' | 'attesa' | 'ok' | 'errore' | 'neutro';

/** Stato del documento: INS, INR, CON, DEF, ANN, ANA, ANC. */
export function tonoStato(stato: string | null | undefined): TonoStato {
  switch (stato) {
    case 'INS':
      return 'neutro';
    case 'CON':
      return 'confermato';
    case 'INR':
      return 'attesa';
    case 'DEF':
      return 'ok';
    case 'ANN':
    case 'ANA':
    case 'ANC':
      return 'errore';
    default:
      return 'neutro';
  }
}

export function iconaStato(stato: string | null | undefined): string {
  switch (stato) {
    case 'INS':
      return 'edit_note';
    case 'INR':
      return 'supervisor_account';
    case 'CON':
      // documento controllato e confermato
      return 'fact_check';
    case 'DEF':
      return 'verified';
    case 'ANN':
    case 'ANA':
    case 'ANC':
      return 'block';
    default:
      return 'radio_button_unchecked';
  }
}

/** Stato del flusso di firma: INS (non inviato), INV, FPF, APP, RUO, RUS e gli annullamenti ANN, ANA, ANC. */
export function tonoFlusso(flusso: string | null | undefined): TonoStato {
  switch (flusso) {
    case 'INV':
    case 'FPF':
      return 'attesa';
    case 'APP':
      return 'ok';
    case 'RUO':
    case 'RUS':
    case 'ANN':
    case 'ANA':
    case 'ANC':
      return 'errore';
    default:
      return 'neutro';
  }
}

export function iconaFlusso(flusso: string | null | undefined): string {
  switch (flusso) {
    case 'INV':
      // inviato alla firma
      return 'forward_to_inbox';
    case 'FPF':
      return 'history_edu';
    case 'APP':
      return 'task_alt';
    case 'RUO':
    case 'RUS':
      return 'report';
    case 'ANN':
    case 'ANA':
    case 'ANC':
      return 'block';
    default:
      return 'schedule';
  }
}

/** Stato con cui un documento compare nei riquadri "da lavorare" della home. */
export interface StatoLavoro {
  /** Chiave di traduzione del testo. */
  testo: string;
  tono: TonoStato;
  icona: string;
}

/**
 * Stato mostrato nella home per i documenti da lavorare, uguale per ordini, rimborsi e annullamenti:
 * da confermare = Non inviato, da inviare alla firma = Confermato, da approvare = Inviato.
 */
export const STATI_LAVORO = {
  nonInviato: { testo: 'missione.form.stato-flusso.INS', tono: tonoFlusso('INS'), icona: iconaFlusso('INS') },
  confermato: { testo: 'documento.passo.confermato', tono: tonoStato('CON'), icona: iconaStato('CON') },
  inviato: { testo: 'missione.form.stato-flusso.INV', tono: tonoFlusso('INV'), icona: iconaFlusso('INV') },
} as const satisfies Record<string, StatoLavoro>;

/** Passi del percorso del documento, nell'ordine (chiavi di traduzione). */
export const PASSI_DOCUMENTO = ['documento.passo.inserito', 'documento.passo.confermato', 'documento.passo.firma', 'documento.passo.approvato'] as const;

/**
 * Passo raggiunto (indice in PASSI_DOCUMENTO), -1 se il documento e' annullato.
 * Inserito (anche se inviato al responsabile del gruppo o respinto) = 0; confermato = 1;
 * inviato alla firma o con la prima firma = 2; approvato o definitivo = 3.
 */
export function passoDocumento(stato: string | null | undefined, flusso: string | null | undefined): number {
  if (tonoStato(stato) === 'errore' || flusso === 'ANN') return -1;
  if (stato === 'DEF' || flusso === 'APP') return 3;
  if (flusso === 'INV' || flusso === 'FPF') return 2;
  if (stato === 'CON') return 1;
  return 0;
}

/**
 * Codice del flusso di firma (INS, INV, FPF, APP, RUO, ANN) ricavato dal testo con cui lo stato arriva alle tabelle:
 * - chiave di traduzione del codice ("missione.form.stato-flusso.INS");
 * - chiave di traduzione della descrizione ("missione.form.stato-flows.FIRMA UO", "stato-rimborso-flows.FIRMATO");
 * - descrizione del server ("Non Inviato", "Alla Firma Uo", "Respinto da Uo").
 * Maiuscole, spazi doppi e spazi non separabili non contano. Restituisce null se il testo e' vuoto.
 * L'ordine dei controlli conta: "Non Inviato" contiene "inviat" e "Prima Firma" contiene "firma".
 */
export function codiceFlussoDaTesto(testo: string | null | undefined): string | null {
  const t = (testo ?? '').replace(/\s+/g, ' ').trim();
  const chiave = /stato-flusso\.([A-Z]+)$/.exec(t);
  if (chiave) return chiave[1];
  const v = t.replace(/^.*stato-(rimborso-)?flows\./, '').toLowerCase();
  if (!v) return null;
  if (/non\s+inviat/.test(v)) return 'INS';
  if (/respint/.test(v)) return 'RUO';
  if (/annullat/.test(v)) return 'ANN';
  if (/prima firma/.test(v)) return 'FPF';
  if (/firmato|approvat/.test(v)) return 'APP';
  if (/firma|inviat/.test(v)) return 'INV';
  return null;
}

/** Tono dello stato del flusso dato come testo: lo stesso del codice, quindi stesso colore ovunque. */
export function tonoFlussoTesto(testo: string | null | undefined): TonoStato {
  return tonoFlusso(codiceFlussoDaTesto(testo));
}

/** Icona dello stato del flusso dato come testo: la stessa del codice. */
export function iconaFlussoTesto(testo: string | null | undefined): string {
  return iconaFlusso(codiceFlussoDaTesto(testo));
}

/** Dati di ordini e rimborsi che servono per riconoscere un documento respinto. */
export interface DocumentoConStato {
  stato?: string | null;
  statoFlusso?: string | null;
  noteRespingi?: string | null;
  decodeStato?: string | null;
  decodeStatoFlusso?: string | null;
}

/**
 * Documento respinto da Uo Spesa: torna a "Inserito" con stato del flusso RUS. null se non e' respinto.
 * Il respingimento del validatore non rientra qui: il documento resta "Inserito".
 */
export function respingimento(d: DocumentoConStato | null | undefined): 'firma' | null {
  if (!d || d.stato !== 'INS') return null;
  return d.statoFlusso === 'RUS' ? 'firma' : null;
}

/** Stato di un documento respinto da Uo Spesa, da passare al traduttore: "Respinto da Uo Spesa". null se non e' respinto. */
export function statoRespinto(d: DocumentoConStato | null | undefined): string | null {
  if (respingimento(d) !== 'firma') return null;
  return (d?.decodeStatoFlusso ?? '').trim() || `missione.form.stato-flusso.${d?.statoFlusso}`;
}

/** Tono e icona dello stato del documento, in rosso se respinto. */
export function aspettoStatoDocumento(d: DocumentoConStato | null | undefined): { tono: TonoStato; icona: string } {
  if (respingimento(d)) return { tono: 'errore', icona: 'report' };
  return { tono: tonoStato(d?.stato), icona: iconaStato(d?.stato) };
}

/** Codici di annullamento, usati sia per lo stato del documento sia per quello del flusso. */
export const STATI_ANNULLATO: readonly string[] = ['ANN', 'ANA', 'ANC'];
