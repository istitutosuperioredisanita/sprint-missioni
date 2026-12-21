import { normalizza } from '../../core/formato/formato';
import type { Faq } from '../faq/faq.component';
import type { OrdineMissione } from '../elenchi/elenchi.service';
import type { AzioneAssistente, PropostaOrdine } from './assistente.service';

/**
 * Assistente senza intelligenza artificiale: tutto nel browser, nessun servizio esterno, nessun costo.
 * - capisce la richiesta dai concetti della frase (sinonimi, italiano e inglese, piccoli errori di battitura);
 * - risponde con una FAQ solo se e' sicuro; se piu' FAQ vanno bene chiede quale, se non capisce propone gli argomenti;
 * - riassume ordini e rimborsi dell'utente (letti con gli elenchi dell'applicazione);
 * - prepara un nuovo ordine chiedendo cio' che manca (destinazione, date, Italia o estero) prima di proporlo.
 */

/** Traduzione con parametri (TranslateService.instant). */
export type Traduci = (chiave: string, parametri?: Record<string, unknown>) => string;

/** Dati che l'assistente locale puo' chiedere all'applicazione. */
export interface FonteLocale {
  faq(): Promise<Faq[]>;
  ordini(anno: number): Promise<OrdineMissione[]>;
  rimborsi(anno: number): Promise<OrdineMissione[]>;
}

/** Ricerca nei documenti dell'utente: tipo e filtri capiti dalla frase. */
export interface RicercaDocumenti {
  tipo: 'ordini' | 'rimborsi';
  anno?: number;
  stato?: StatoCercato;
  destinazione?: string;
  /** Numero "anno/numero" di un documento preciso. */
  numero?: string;
  ultimo?: boolean;
  quanti?: boolean;
}

/**
 * Memoria della conversazione per la domanda successiva: nuovo ordine in preparazione, ultimi documenti mostrati
 * (per "apri il primo", "e i rimborsi?"), ultima domanda alle FAQ (per "e per il taxi?"), scelte proposte ("la seconda").
 */
export interface ContestoAssistente {
  tipo: 'ordine' | 'documenti' | 'faq' | 'scelta';
  proposta?: PropostaOrdine;
  documenti?: RicercaDocumenti & { trovati: { id: number; anno: number; numero: number }[] };
  domanda?: string;
  scelte?: string[];
}

export interface RispostaLocale {
  testo: string;
  azioni: AzioneAssistente[];
  /** Frasi da proporre come pulsanti: cliccandole si inviano come domanda. */
  suggerimenti?: string[];
  /** Contesto per la domanda successiva (null o assente: nessuno). */
  contesto?: ContestoAssistente | null;
}

type StatoCercato = 'inseriti' | 'confermati' | 'firma' | 'respinti' | 'definitivi' | 'annullati';

type Concetto = 'ordine' | 'rimborso' | 'annullamento' | 'nuovo' | 'richiesta' | 'inserimento' | 'modifica' | 'viaggio' | 'miei' | 'stato' | 'elenco' | 'taxi' | 'auto' | 'propria'
  | 'noleggio' | 'patente' | 'manuale' | 'firma' | 'anticipo' | 'giustificativo' | 'pagamento' | 'estero' | 'italia'
  | 'respinto' | 'autorizzazione' | 'validazione' | 'spesa' | 'pasto' | 'alloggio';

/** Concetti e parole (gia' normalizzate) che li esprimono: la parola intera deve combaciare. */
const SINONIMI: [Concetto, RegExp][] = [
  ['rimborso', /^(rimbors\w*|refund\w*|reimburs\w*|liquidazion\w*)$/],
  ['ordine', /^(ordin[ei]|mission[ei]|mission|trasfert[ae]|viaggi?o?|order\w*|trip\w*)$/],
  ['annullamento', /^(annull\w*|cancell\w*|revoc\w*|cancel\w*)$/],
  ['nuovo', /^(nuov[oaie]|crea\w*|prepar\w*|compil\w*|fammi|fai|aprire|apri|new|create|prepare)$/],
  ['richiesta', /^(richied(o|i|e|ere|ete|ono)|chied(o|i|e|ere|ete|ono)|richiest[oaie]|request|ask)$/],
  ['inserimento', /^(inser\w*|caric[oa]|caricar\w*|mett\w*|aggiung\w*|upload\w*|add)$/],
  ['modifica', /^(modific\w*|cambi\w*|correg\w*|variar\w*|change\w*|edit\w*)$/],
  ['viaggio', /^(andare|vado|andro|partire|parto|recarmi|trasferirmi|travel\w*|go)$/],
  ['miei', /^(mio|mia|miei|mie|my|mine)$/],
  ['stato', /^(punto|situazione|avanzamento|status|pagat[oaie]|approvat[oaie])$/],
  ['elenco', /^(elenc\w*|list[ae]|list)$/],
  ['taxi', /^(taxi|tassi|cab)$/],
  ['auto', /^(auto|automobil[ei]|macchin[ae]|vettur[ae]|car)$/],
  ['propria', /^(propri[oaie]|personal[ei]|own)$/],
  ['noleggio', /^(noleg\w*|rent\w*|sharing|carsharing)$/],
  ['patente', /^(patent[ei]|licen[cs]e)$/],
  ['manuale', /^(manual[ei]|manual|guid[ae]|istruzion[ei])$/],
  ['firma', /^(firm[ae]|firmar\w*|firmatari\w*|happysign|sign\w*)$/],
  ['anticipo', /^(anticip\w*|advance)$/],
  ['giustificativo', /^(giustificativ\w*|ricevut[ae]|scontrin[oi]|fattur[ae]|receipt\w*|allegat[oi]|allegare)$/],
  ['pagamento', /^(pagament[oi]|iban|bonific\w*|payment\w*)$/],
  ['estero', /^(ester[oa]|abroad|foreign|stranier[oaie])$/],
  ['italia', /^(italia|itali[ae]|italy|nazional[ei])$/],
  ['respinto', /^(respint\w*|respinge\w*|rifiut\w*|reject\w*)$/],
  ['autorizzazione', /^(autorizzazion[ei]|authori[sz]ation\w*)$/],
  ['validazione', /^(valid\w*|contabil[ei])$/],
  ['spesa', /^(spes[ae]|cost[oi]|expense\w*)$/],
  ['pasto', /^(past[oi]|pranz[oi]|cen[ae]|meal\w*)$/],
  ['alloggio', /^(alloggi?o?|albergh?[oi]|hotel)$/],
];

/** Parole intere note, per correggere gli errori di battitura (con quelle delle FAQ). */
const FORME = ('rimborso rimborsi rimborsare ordine ordini missione missioni trasferta annullare annullamento taxi anticipo ' +
  'patente noleggio giustificativi ricevute scontrini fatture firma firmare manuale manuali pagamento estero italia ' +
  'respinto autorizzazione autorizzazioni validazione spese pasti albergo automobile macchina propria situazione elenco ' +
  'nuovo preparare inserire allegati').split(' ');

/** Parole che non servono a capire la richiesta. */
const VUOTE = new Set(
  ('il lo la i gli le un uno una di a ad da in con su per tra fra e ed o ma se che cosa come dove ' +
    'quale quali quanto quanti mi ti si ci vi ne non piu posso puo puoi devo deve sono e ho ha hanno del della dei delle ' +
    'dello degli al allo alla ai agli alle dal dalla dai dalle nel nella nei nelle sul sulla sei sia essere fare faccio ' +
    'mai anche gia ancora tutto tutti questo questa quello quella qui vorrei voglio grazie favore piacere ' +
    'the an of to for on is are can how what do me please want would like with at it this that').split(' '),
);

/** Inizio di una domanda sulle regole: risponde la FAQ. */
const DOMANDA = /^(come|perche|quando|chi|cosa|che cosa|quale|quali|quanto|quanti|dove|posso|si puo|e possibile|devo|serve|servono|how|why|when|who|what|where|can|do i|is it)\b/;
/** Saluti e richieste di aiuto. */
const SALUTO = /^(ciao|salve|buongiorno|buonasera|aiuto|help|hello|hi|hey|cosa sai fare|che cosa sai fare|cosa puoi fare|what can you do)\W*$/;
/** Rinuncia al nuovo ordine in preparazione. */
const RINUNCIA = /^(no|annulla|lascia (stare|perdere)|basta|stop|niente|non importa|cancel|forget it|never mind)\b/;

/** Concetti che dicono cosa fare (verbi), non l'argomento. */
const AZIONI = new Set<Concetto>(['nuovo', 'richiesta', 'inserimento', 'modifica', 'viaggio']);

/** Concetti di una richiesta sui propri documenti. */
const DOCUMENTI = new Set<Concetto>(['ordine', 'rimborso', 'miei', 'stato', 'elenco']);

/** Argomenti delle FAQ: concetto che li indica e nome della categoria. */
const ARGOMENTI: { nome: string; concetto: Concetto; categoria: RegExp }[] = [
  { nome: 'ordine', concetto: 'ordine', categoria: /ordine di missione|mission order|^ordine$/ },
  { nome: 'autorizzazioni', concetto: 'autorizzazione', categoria: /autorizzazion|authori[sz]ation/ },
  { nome: 'anticipo', concetto: 'anticipo', categoria: /anticip|advance/ },
  { nome: 'rimborso', concetto: 'rimborso', categoria: /rimbors|reimburs/ },
  { nome: 'validazione', concetto: 'validazione', categoria: /validazion|contabil|validation/ },
  { nome: 'annullamento', concetto: 'annullamento', categoria: /annullament|cancel/ },
  { nome: 'firme', concetto: 'firma', categoria: /firm|stati|flusso|sign|status|flow/ },
];

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre',
  'novembre', 'dicembre'];
const MESI_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october',
  'november', 'december'];

/** Una parola utile della domanda: forma (corretta), concetto che esprime e radice per il confronto con le FAQ. */
interface Termine {
  parola: string;
  concetto: Concetto | null;
  radice: string;
}

export async function rispondiLocale(
  domanda: string,
  fonte: FonteLocale,
  t: Traduci,
  oggi = new Date(),
  contesto: ContestoAssistente | null = null,
): Promise<RispostaLocale> {
  const r = await rispondi(domanda, fonte, t, oggi, contesto);
  // le scelte proposte restano in memoria: "la seconda" sceglie la seconda
  if (r.suggerimenti?.length) r.contesto = { ...(r.contesto ?? { tipo: 'scelta' }), scelte: r.suggerimenti };
  return r;
}

const ORDINALI: Record<string, number> = {
  primo: 0, prima: 0, '1': 0, first: 0, secondo: 1, seconda: 1, '2': 1, second: 1, terzo: 2, terza: 2, '3': 2, third: 2,
  quarto: 3, quarta: 3, '4': 3, fourth: 3, quinto: 4, quinta: 4, '5': 4, fifth: 4,
};
const ORDINALE = /^(?:(?:apri|aprimi|open|mostra|vedi|scelgo|voglio)\s+)?(?:il|la|l'|lo|the)?\s*(primo|prima|secondo|seconda|terzo|terza|quarto|quarta|quinto|quinta|ultimo|ultima|last|first|second|third|fourth|fifth|[1-5])\b/;
/** Ringraziamenti e conferme brevi. */
const GRAZIE = /^(grazie|grazie mille|ok|okay|perfetto|va bene|ottimo|benissimo|chiaro|capito|thanks|thank you|great|perfect)\W*$/;
/** "No, non e' questa": la risposta della FAQ non era quella giusta. */
const NON_QUESTA = /^(no\b|non (e|era) (questa|questo|quella|quello|giusta|giusto)|non (mi )?serve|non c'entra|nessuna|altro|altre|none|not this|wrong)/;

async function rispondi(
  domanda: string,
  fonte: FonteLocale,
  t: Traduci,
  oggi: Date,
  contesto: ContestoAssistente | null,
): Promise<RispostaLocale> {
  const testo = normalizza(domanda).replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
  const termini = terminiDi(testo);
  const c = new Set(termini.map((x) => x.concetto).filter((x): x is Concetto => !!x));
  const domandaRegola = DOMANDA.test(testo);

  if (GRAZIE.test(testo)) {
    return { testo: t('assistente.locale.prego'), azioni: [], contesto: contesto?.tipo === 'ordine' ? contesto : null };
  }

  // nuovo ordine in preparazione: la risposta completa i dati che mancano
  if (contesto?.tipo === 'ordine' && contesto.proposta) {
    if (RINUNCIA.test(testo)) return { testo: t('assistente.locale.ordine.rinuncia'), azioni: [], contesto: null };
    const aggiunta = domandaRegola ? {} : analizzaOrdine(domanda, oggi, !contesto.proposta['destinazione']);
    if (Object.keys(aggiunta).length) return flussoOrdine({ ...contesto.proposta, ...aggiunta }, t, oggi);
  }

  // "apri il primo", "il secondo", "la seconda": un documento appena mostrato o una delle scelte proposte
  const ordinale = ORDINALE.exec(testo);
  if (ordinale && testo.split(' ').length <= 5) {
    const parola = ordinale[1];
    const trovati = contesto?.documenti?.trovati ?? [];
    const apri = /^(apri|aprimi|open|mostra|vedi)\b/.test(testo) || contesto?.tipo === 'documenti' || !contesto?.scelte?.length;
    if (trovati.length && apri) {
      const d = /^(ultim|last)/.test(parola) ? trovati[trovati.length - 1] : trovati[ORDINALI[parola] ?? -1];
      if (d) return apriDocumento(contesto!.documenti!.tipo, d, t, contesto);
    }
    const scelte = contesto?.scelte ?? [];
    const i = /^(ultim|last)/.test(parola) ? scelte.length - 1 : ORDINALI[parola] ?? -1;
    if (scelte[i]) return rispondi(scelte[i], fonte, t, oggi, contesto);
  }
  // "aprilo", "apri l'ordine 2026/5"
  if (contesto?.documenti?.trovati.length === 1 && /^(aprilo|aprila|apri(lo|la)? (quello|quella|questo|questa)?|open it)\W*$/.test(testo)) {
    return apriDocumento(contesto.documenti.tipo, contesto.documenti.trovati[0], t, contesto);
  }

  if (SALUTO.test(testo) || !testo) return aiuto(t);

  // "no, non e' questa": le altre possibilita'
  if (NON_QUESTA.test(testo) && testo.split(' ').length <= 6 && contesto?.tipo === 'faq') {
    if (contesto.scelte?.length) return { testo: t('assistente.locale.forse'), azioni: [], suggerimenti: contesto.scelte };
    return nonCapito(t, c);
  }

  // seguito sui documenti: "e i rimborsi?", "e nel 2025?", "solo quelli in firma"
  if (contesto?.documenti && /^(e|ed|solo|soltanto|only|and|anche)\b/.test(testo)) {
    const ricerca = ricercaDocumenti(testo, oggi, contesto.documenti.tipo);
    const cambio = c.has('rimborso') && !c.has('ordine') ? 'rimborsi' : c.has('ordine') && !c.has('rimborso') ? 'ordini' : contesto.documenti.tipo;
    const precedente: RicercaDocumenti = { tipo: cambio, anno: contesto.documenti.anno, stato: contesto.documenti.stato, destinazione: contesto.documenti.destinazione };
    const nuova = { ...precedente, ...pulisci(ricerca), tipo: cambio };
    return documenti(nuova, fonte, t, oggi);
  }
  // seguito sulle FAQ: "e per il taxi?" riprende la domanda di prima con l'argomento nuovo
  if (contesto?.tipo === 'faq' && contesto.domanda && /^(e|ed|and)\b/.test(testo) && testo.split(' ').length <= 6) {
    const base = parole(contesto.domanda).filter((p) => VUOTE.has(p) || DOMANDA.test(p) || AZIONI.has(concettoDi(p) as Concetto)).join(' ');
    const unita = `${base} ${testo.replace(/^(e|ed|and)\s+(per\s+|for\s+)?/, '')}`;
    const risposta = cercaFaq(unita, await fonte.faq(), t);
    if (risposta) return { ...risposta, contesto: { tipo: 'faq', domanda: unita } };
  }

  // "devo fare una missione a Bologna dal 3 al 5 febbraio": destinazione e date bastano, anche con "devo"
  const datiViaggio = c.has('ordine') || c.has('viaggio') ? analizzaOrdine(domanda, oggi, false) : {};
  // "ordini per Parigi" (al plurale, senza "nuovo") sono i documenti gia' fatti, non un ordine da preparare
  const elencoPlurale = /\b(ordini|rimborsi|orders|reimbursements)\b/.test(testo) && !c.has('nuovo');
  if (!c.has('rimborso') && !c.has('annullamento') && !c.has('miei') && !c.has('elenco') && !elencoPlurale && datiViaggio['destinazione']
    && (datiViaggio['dataInizioMissione'] || datiViaggio[GIORNI] || c.has('viaggio') || !domandaRegola)) {
    return flussoOrdine(datiViaggio, t, oggi);
  }

  // "Domande frequenti: rimborso": le domande di quell'argomento
  if (/^(domande frequenti|faq|frequently asked questions)\b/.test(testo)) {
    const argomento = ARGOMENTI.find((a) => c.has(a.concetto));
    if (argomento) return domandeArgomento(argomento.nome, await fonte.faq(), t);
  }

  // i miei ordini / i miei rimborsi, anche con filtri: "i miei ordini in firma", "rimborsi del 2025",
  // "quanti ordini ho fatto per Milano?", "il mio ultimo rimborso", "ordine 2026/5" (non "chi firma il mio ordine?")
  const ricerca = ricercaDocumenti(testo, oggi, c.has('rimborso') && !c.has('ordine') ? 'rimborsi' : 'ordini');
  // "in firma", "respinti", "annullati" sono filtri sugli stati, non un altro argomento
  const filtroStato = new Set<Concetto>(['stato', ...(ricerca.stato === 'firma' ? ['firma' as const] : []),
    ...(ricerca.stato === 'respinti' ? ['respinto' as const] : []), ...(ricerca.stato === 'annullati' ? ['annullamento' as const] : [])]);
  const altroArgomento = [...c].some((x) => !DOCUMENTI.has(x) && !filtroStato.has(x));
  // con i filtri serve un riferimento ai propri documenti: "i miei", "ordini" o "rimborsi" al plurale, "quanti", un numero
  const plurale = /\b(ordini|rimborsi|missioni|trasferte|orders|reimbursements|missions)\b/.test(testo);
  const conFiltri = !!(ricerca.stato || ricerca.numero || ricerca.ultimo || ricerca.quanti || ricerca.anno || ricerca.destinazione) && (plurale || !!ricerca.quanti || !!ricerca.ultimo);
  const suiDocumenti = /\ba che punto\b/.test(testo) || ricerca.numero
    || !altroArgomento && (c.has('miei') || c.has('elenco') || c.has('stato') && !domandaRegola && plurale || conFiltri && (c.has('ordine') || c.has('rimborso')) && !c.has('nuovo') && (!domandaRegola || ricerca.quanti));
  if (suiDocumenti && !(c.has('annullamento') && !ricerca.stato)) {
    if (c.has('ordine') && !c.has('rimborso') || c.has('rimborso') || ricerca.numero) return documenti(ricerca, fonte, t, oggi);
    if (!domandaRegola || /\ba che punto\b/.test(testo)) {
      return { testo: t('assistente.locale.scegli.documenti'), azioni: [], suggerimenti: [t('assistente.esempi.stato-ordini'), t('assistente.esempi.stato-rimborsi')] };
    }
  }

  if (!domandaRegola) {
    // annullare: un ordine o un rimborso?
    if (c.has('annullamento')) {
      if (c.has('rimborso')) return paginaConTesto('annullamento-rimborso', t);
      if (c.has('ordine')) return paginaConTesto('annullamento-ordine', t);
      return { testo: t('assistente.locale.scegli.annullamento'), azioni: [], suggerimenti: [t('assistente.locale.scelte.annulla-ordine'), t('assistente.locale.scelte.annulla-rimborso')] };
    }
    // nuovo ordine, anche senza verbo: "ordine per Milano dal 10/03 al 12/03"
    const nuovo = c.has('nuovo') || c.has('richiesta') || c.has('inserimento');
    if (c.has('ordine') && !c.has('rimborso') && (nuovo || Object.keys(datiViaggio).length)) return flussoOrdine(datiViaggio, t, oggi);
    if (c.has('rimborso') && nuovo) {
      return { ...paginaConTesto('nuovo-rimborso', t), suggerimenti: [t('assistente.esempi.quando-rimborso')] };
    }
    if (nuovo && !c.has('ordine') && !c.has('rimborso') && termini.length <= 2) {
      return { testo: t('assistente.locale.scegli.nuovo'), azioni: [], suggerimenti: [t('assistente.esempi.nuovo-ordine'), t('assistente.locale.scelte.nuovo-rimborso')] };
    }
    if (c.has('patente') && termini.length <= 3) return paginaConTesto('dati-patente', t);
    if (c.has('manuale') && termini.length <= 3) return paginaConTesto('manuali', t);
    if (c.has('auto') && c.has('propria') && termini.length <= 3) return paginaConTesto('auto-propria', t);
  }

  // una parola sola che indica un argomento ("rimborso", "ordini"): cosa serve?
  const argomentoSolo = termini.length === 1 ? ARGOMENTI.find((a) => a.concetto === termini[0].concetto) : undefined;
  if (argomentoSolo) return menuArgomento(argomentoSolo.nome, t);

  const risposta = cercaFaq(domanda, await fonte.faq(), t);
  const [paginaUtile] = paginePerConcetti(c);
  if (risposta && (risposta.azioni.length || !paginaUtile)) {
    return { ...risposta, azioni: [...paginePerConcetti(c), ...risposta.azioni].slice(0, 2), contesto: { tipo: 'faq', domanda } };
  }
  // nessuna FAQ sicura, ma la domanda riguarda una pagina ("dove trovo i manuali?"): la pagina giusta
  if (paginaUtile) return paginaConTesto(paginaUtile.pagina, t);
  return nonCapito(t, c);
}

function aiuto(t: Traduci): RispostaLocale {
  return { testo: t('assistente.locale.aiuto'), azioni: [], suggerimenti: suggerimentiArgomenti(t) };
}

/** Non e' chiaro cosa serve: niente risposte a caso, si propongono le strade possibili. */
function nonCapito(t: Traduci, c: Set<Concetto>): RispostaLocale {
  const argomento = ARGOMENTI.find((a) => c.has(a.concetto));
  if (argomento) {
    return { ...menuArgomento(argomento.nome, t), testo: t('assistente.locale.non-capito-argomento', { argomento: t(`assistente.locale.argomenti.${argomento.nome}`) }) };
  }
  return { testo: t('assistente.locale.non-capito'), azioni: [pagina('faq')], suggerimenti: suggerimentiArgomenti(t) };
}

function domandeFrequenti(nome: string, t: Traduci): string {
  return t('assistente.locale.domande-argomento', { argomento: t(`assistente.locale.argomenti.${nome}`) });
}

function suggerimentiArgomenti(t: Traduci): string[] {
  return [t('assistente.esempi.stato-ordini'), t('assistente.esempi.stato-rimborsi'), t('assistente.esempi.nuovo-ordine'),
    ...ARGOMENTI.map((a) => domandeFrequenti(a.nome, t))];
}

/** Cosa si puo' fare su un argomento: i propri documenti, un nuovo documento, le domande frequenti. */
function menuArgomento(nome: string, t: Traduci): RispostaLocale {
  const faq = domandeFrequenti(nome, t);
  const suggerimenti = nome === 'ordine'
    ? [t('assistente.esempi.stato-ordini'), t('assistente.esempi.nuovo-ordine'), faq]
    : nome === 'rimborso'
      ? [t('assistente.esempi.stato-rimborsi'), t('assistente.locale.scelte.nuovo-rimborso'), faq]
      : nome === 'annullamento'
        ? [t('assistente.locale.scelte.annulla-ordine'), t('assistente.locale.scelte.annulla-rimborso'), faq]
        : [faq];
  return { testo: t('assistente.locale.scegli.argomento', { argomento: t(`assistente.locale.argomenti.${nome}`) }), azioni: [], suggerimenti };
}

/** Le domande delle FAQ di un argomento, da scegliere. */
function domandeArgomento(nome: string, faq: Faq[], t: Traduci): RispostaLocale {
  const argomento = ARGOMENTI.find((a) => a.nome === nome)!;
  const domande = faq.filter((f) => argomento.categoria.test(normalizza(f.tipo ?? ''))).map((f) => (f.anomalia ?? '').trim()).filter(Boolean);
  if (!domande.length) return { testo: t('assistente.locale.argomento-vuoto'), azioni: [pagina('faq')] };
  return { testo: t('assistente.locale.argomento', { argomento: t(`assistente.locale.argomenti.${nome}`) }), azioni: [], suggerimenti: domande.slice(0, 10) };
}

function paginaConTesto(nome: string, t: Traduci): RispostaLocale {
  return { testo: t(`assistente.locale.pagina.${nome}`), azioni: [pagina(nome)] };
}

/** Pagina utile per i concetti della domanda, accanto alla risposta della FAQ. */
function paginePerConcetti(c: Set<Concetto>): AzioneAssistente[] {
  const pagine: string[] = [];
  if (c.has('annullamento') && c.has('rimborso')) pagine.push('annullamento-rimborso');
  else if (c.has('annullamento') && c.has('ordine')) pagine.push('annullamento-ordine');
  else if ((c.has('nuovo') || c.has('inserimento')) && c.has('rimborso')) pagine.push('nuovo-rimborso');
  else if ((c.has('nuovo') || c.has('inserimento')) && c.has('ordine')) pagine.push('nuovo-ordine');
  if (c.has('auto') && c.has('propria')) pagine.push('auto-propria');
  if (c.has('patente')) pagine.push('dati-patente');
  if (c.has('manuale')) pagine.push('manuali');
  return pagine.slice(0, 1).map((p) => pagina(p));
}

function pagina(nome: string, id?: number, numero?: string): AzioneAssistente {
  return numero ? { tipo: 'pagina', pagina: nome, id: id ?? null, numero } : { tipo: 'pagina', pagina: nome, id: id ?? null };
}

/** Stati che si possono chiedere a parole ("in firma", "respinti"...) e come riconoscerli nei documenti. */
const STATI_CERCATI: [StatoCercato, RegExp, (stato: string, flusso: string, testo: string) => boolean][] = [
  ['firma', /\b(in firma|da firmare|alla firma|in attesa di firma|to sign|being signed)\b/, (s, f, x) => ['INV', 'FPF'].includes(f) || /in firma|inviat/.test(x)],
  ['respinti', /\b(respint\w*|rifiutat\w*|rejected)\b/, (s, f, x) => s === 'INR' || ['RUO', 'RUS'].includes(f) || /respint/.test(x)],
  ['annullati', /\b(annullat\w*|cancell?ed)\b/, (s, f, x) => ['ANN', 'ANA', 'ANC'].includes(s) || ['ANN', 'ANA', 'ANC'].includes(f) || /annullat/.test(x)],
  ['definitivi', /\b(definitiv\w*|approvat\w*|firmat\w*|conclus\w*|approved|signed)\b/, (s, f, x) => s === 'DEF' || f === 'APP' || /definitiv|approvat/.test(x)],
  ['confermati', /\b(confermat\w*|confirmed)\b/, (s, f, x) => s === 'CON' || /confermat/.test(x)],
  ['inseriti', /\b(bozz\w*|inserit\w*|da inviare|non inviat\w*|draft\w*)\b/, (s, f, x) => s === 'INS' && (!f || f === 'INS') || !s && /inserit/.test(x)],
];

/** Tipo e filtri di una richiesta sui documenti. */
export function ricercaDocumenti(testo: string, oggi: Date, tipo: 'ordini' | 'rimborsi'): RicercaDocumenti {
  const r: RicercaDocumenti = { tipo };
  const numero = /\b(20\d\d)\s*\/\s*(\d{1,6})\b/.exec(testo);
  if (numero) r.numero = `${numero[1]}/${+numero[2]}`;
  const anno = /\b(?:nel|del|dal|anno|in|of|for)?\s*(20\d\d)\b(?!\s*\/)/.exec(testo.replace(/\b20\d\d\s*\/\s*\d+/g, ''));
  if (anno) r.anno = +anno[1];
  else if (/\b(anno scorso|scorso anno|anno passato|last year)\b/.test(testo)) r.anno = oggi.getFullYear() - 1;
  else if (/\b(quest'?anno|anno corrente|this year)\b/.test(testo)) r.anno = oggi.getFullYear();
  r.stato = STATI_CERCATI.find(([, re]) => re.test(testo))?.[0];
  const luogo = destinazioneDi(testo);
  if (luogo && !/^(firma|bozza)/i.test(luogo)) r.destinazione = luogo;
  if (/\b(ultim[oa]|piu recente|last|latest)\b/.test(testo)) r.ultimo = true;
  if (/\b(quant[ie]|how many|numero di)\b/.test(testo)) r.quanti = true;
  return pulisci(r) as RicercaDocumenti;
}

function pulisci<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== false)) as Partial<T>;
}

function corrisponde(d: OrdineMissione, r: RicercaDocumenti): boolean {
  if (r.numero && `${d.anno}/${d.numero}` !== r.numero) return false;
  if (r.destinazione && !normalizza(d.destinazione ?? '').includes(normalizza(r.destinazione))) return false;
  if (r.stato) {
    const verifica = STATI_CERCATI.find(([s]) => s === r.stato)![2];
    if (!verifica(d.stato ?? '', d.statoFlusso ?? '', normalizza(`${d.decodeStatoFlusso ?? ''} ${d.decodeStato ?? ''}`))) return false;
  }
  return true;
}

/** Documenti dell'utente (anno chiesto o corrente; senza filtri e senza risultati, l'anno prima) con lo stato. */
async function documenti(ricerca: RicercaDocumenti, fonte: FonteLocale, t: Traduci, oggi: Date): Promise<RispostaLocale> {
  const tipo = ricerca.tipo;
  const leggi = (a: number) => (tipo === 'ordini' ? fonte.ordini(a) : fonte.rimborsi(a));
  let annoLetto: number | string = ricerca.numero ? +ricerca.numero.slice(0, 4) : ricerca.anno ?? oggi.getFullYear();
  let trovati = (await leggi(+annoLetto)).filter((d) => corrisponde(d, ricerca));
  const libera = ricerca.anno === undefined && !ricerca.numero;
  if (libera && (ricerca.stato || ricerca.destinazione)) {
    // con un filtro senza anno: quest'anno e l'anno scorso insieme
    trovati = [...trovati, ...(await leggi(oggi.getFullYear() - 1)).filter((d) => corrisponde(d, ricerca))];
    annoLetto = `${oggi.getFullYear() - 1}–${oggi.getFullYear()}`;
  } else if (!trovati.length && libera) {
    annoLetto = oggi.getFullYear() - 1;
    trovati = (await leggi(annoLetto)).filter((d) => corrisponde(d, ricerca));
  }
  trovati.sort((a, b) => (b.anno ?? 0) - (a.anno ?? 0) || (b.numero ?? 0) - (a.numero ?? 0));
  const memoria = (elenco: OrdineMissione[]): ContestoAssistente => ({
    tipo: 'documenti',
    documenti: { ...ricerca, trovati: elenco.map((d) => ({ id: d.id, anno: d.anno, numero: d.numero })) },
  });
  const elencoPagina = pagina(tipo === 'ordini' ? 'elenco-ordini' : 'elenco-rimborsi');
  const filtro = [ricerca.stato ? t(`assistente.locale.stati.${ricerca.stato}`) : '', ricerca.destinazione ? t('assistente.locale.per-destinazione', { destinazione: ricerca.destinazione }) : '']
    .filter(Boolean).join(', ');
  const tipoTesto = t(`assistente.locale.tipi.${tipo}`);

  if (ricerca.numero) {
    const d = trovati[0];
    if (!d) return { testo: t('assistente.locale.documento-non-trovato', { tipo: tipoTesto, numero: ricerca.numero }), azioni: [elencoPagina] };
    return apriDocumento(tipo, d, t, memoria([d]), riga(d));
  }
  if (!trovati.length) {
    const testo = filtro || ricerca.anno !== undefined
      ? t('assistente.locale.nessun-filtro', { tipo: tipoTesto, filtro: filtro || '–', anno: annoLetto })
      : t(`assistente.locale.nessun-${tipo}`);
    return { testo, azioni: [elencoPagina], contesto: memoria([]) };
  }
  const mostrati = ricerca.ultimo ? trovati.slice(0, 1) : trovati.slice(0, 5);
  const intestazione = ricerca.ultimo
    ? t(`assistente.locale.ultimo-${tipo}`)
    : t(`assistente.locale.elenco-${tipo}`, { totale: trovati.length, anno: annoLetto });
  const dettaglio = tipo === 'ordini' ? 'ordine' : 'rimborso';
  const testo = [intestazione, filtro ? t('assistente.locale.filtro', { filtro }) : '', mostrati.map(riga).join('\n')].filter(Boolean).join('\n\n');
  const seguito = ricerca.ultimo ? [] : [t(tipo === 'ordini' ? 'assistente.locale.seguito.rimborsi' : 'assistente.locale.seguito.ordini'),
    ...(ricerca.stato ? [] : [t('assistente.locale.seguito.firma')])];
  return {
    testo,
    azioni: [elencoPagina, ...mostrati.slice(0, 2).map((d) => pagina(dettaglio, d.id, `${d.anno}/${d.numero}`))],
    suggerimenti: seguito,
    contesto: memoria(mostrati),
  };
}

function riga(d: OrdineMissione): string {
  const stato = d.decodeStatoFlusso || d.decodeStato || d.stato || '';
  const date = d.dataInizioMissione ? ` (${dataBreve(d.dataInizioMissione)})` : '';
  return `- **${d.anno}/${d.numero}** – ${d.destinazione ?? ''}${date}: *${stato}*`;
}

/** Un documento preciso: riga con lo stato e il pulsante per aprirlo. */
function apriDocumento(tipo: 'ordini' | 'rimborsi', d: { id: number; anno: number; numero: number }, t: Traduci,
  contesto: ContestoAssistente | null, descrizione = ''): RispostaLocale {
  const numero = `${d.anno}/${d.numero}`;
  const testo = t(`assistente.locale.documento-${tipo}`, { numero }) + (descrizione ? `\n\n${descrizione}` : '');
  return { testo, azioni: [pagina(tipo === 'ordini' ? 'ordine' : 'rimborso', d.id, numero)], contesto };
}

// ---------------------------------------------------------------------------------------------------------------
// Parole, concetti e ricerca nelle FAQ
// ---------------------------------------------------------------------------------------------------------------

function parole(testo: string): string[] {
  return normalizza(testo).replace(/[’`]/g, "'").replace(/\ba carico\b/g, 'acarico').split(/[^a-z0-9]+/).filter((p) => p.length > 1);
}

function concettoDi(parola: string): Concetto | null {
  return SINONIMI.find(([, re]) => re.test(parola))?.[0] ?? null;
}

/** Radice per il confronto: il concetto, oppure la parola senza le desinenze piu' comuni. */
function radiceDi(parola: string): string {
  const c = concettoDi(parola);
  if (c) return `#${c}`;
  const r = parola.replace(/(azioni|azione|amento|imento|mente|zioni|zione|are|ere|ire|ato|ata|ati|ate|ito|ita|iti|ite|i|e|a|o)$/, '');
  return r.length >= 4 ? r : parola;
}

/** Distanza di modifica (con lo scambio di due lettere vicine), oltre il massimo non serve il valore esatto. */
function distanza(a: string, b: string, massimo: number): number {
  if (Math.abs(a.length - b.length) > massimo) return massimo + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** La parola nota piu' vicina se e' un errore di battitura (stessa iniziale, 1 lettera o 2 nelle parole lunghe). */
function correggi(parola: string, vocabolario: Set<string>): string {
  if (parola.length < 4 || vocabolario.has(parola) || concettoDi(parola) || /\d/.test(parola)) return parola;
  const massimo = parola.length >= 7 ? 2 : 1;
  let migliore = parola;
  let minimo = massimo + 1;
  for (const v of vocabolario) {
    if (v[0] !== parola[0]) continue;
    const dist = distanza(parola, v, massimo);
    if (dist < minimo) {
      minimo = dist;
      migliore = v;
    }
  }
  return migliore;
}

let vocabolarioFaq: { faq: Faq[] | undefined; parole: Set<string> } | null = null;

function vocabolario(faq?: Faq[]): Set<string> {
  if (vocabolarioFaq && vocabolarioFaq.faq === faq) return vocabolarioFaq.parole;
  const insieme = new Set(FORME);
  for (const f of faq ?? []) for (const p of parole(`${f.tipo ?? ''} ${f.anomalia ?? ''} ${f.risposta ?? ''}`)) if (p.length >= 4) insieme.add(p);
  vocabolarioFaq = { faq, parole: insieme };
  return insieme;
}

/** Parole utili della domanda, corrette, con il concetto che esprimono (una volta per radice). */
function terminiDi(testo: string, faq?: Faq[]): Termine[] {
  const voc = vocabolario(faq);
  const visti = new Set<string>();
  const termini: Termine[] = [];
  for (const p of parole(testo)) {
    if (VUOTE.has(p) || p.length < 3) continue;
    const parola = correggi(p, voc);
    const radice = radiceDi(parola);
    if (visti.has(radice)) continue;
    visti.add(radice);
    termini.push({ parola, concetto: concettoDi(parola), radice });
  }
  // "la mia auto", "la mia macchina": l'auto propria
  const mia = termini.find((x) => x.concetto === 'miei');
  if (mia && termini.some((x) => x.concetto === 'auto') && !termini.some((x) => x.concetto === 'propria')) {
    Object.assign(mia, { concetto: 'propria', radice: '#propria' });
  }
  return termini;
}

interface VoceFaq {
  f: Faq;
  domanda: string[];
  categoria: string[];
  risposta: string[];
  testoDomanda: string;
}

let indiceFaq: { faq: Faq[]; voci: VoceFaq[] } | null = null;

function indicizza(faq: Faq[]): VoceFaq[] {
  if (indiceFaq?.faq === faq) return indiceFaq.voci;
  const radici = (s: string) => [...new Set(parole(s).filter((p) => !VUOTE.has(p)).map(radiceDi))];
  const voci = faq.map((f) => ({
    f,
    domanda: radici(f.anomalia ?? ''),
    categoria: radici(f.tipo ?? ''),
    risposta: radici(f.risposta ?? ''),
    testoDomanda: confronto(f.anomalia ?? ''),
  }));
  indiceFaq = { faq, voci };
  return voci;
}

function confronto(testo: string): string {
  return normalizza(testo).replace(/[^a-z0-9]+/g, ' ').trim();
}

function contiene(radici: string[], r: string): boolean {
  return radici.some((x) => x === r || !r.startsWith('#') && !x.startsWith('#') && Math.min(x.length, r.length) >= 5 && (x.startsWith(r) || r.startsWith(x)));
}

/**
 * Punteggio di ogni FAQ: le parole trovate nella domanda della FAQ valgono 3, nella categoria 2, nella risposta 1.
 * Le parole che non compaiono in nessuna FAQ ("metto", "vorrei") non contano; `copertura` dice quante parole della
 * domanda le FAQ conoscono: se sono poche la risposta non e' sicura.
 */
export function punteggiFaq(domanda: string, faq: Faq[]): { f: Faq; punti: number; inDomanda: number; copertura: number; stessoTipo: boolean; precisione: number; base: number }[] {
  const termini = terminiDi(domanda, faq).filter((x) => x.concetto !== 'miei');
  if (!termini.length) return [];
  const voci = indicizza(faq);
  // stesso tipo di domanda ("perche...", "quando...", "chi..."): a parita' vince la FAQ che inizia allo stesso modo
  const tipoDomanda = /^(come|perche|quando|chi|dove|how|why|when|who|where)\b/.exec(confronto(domanda))?.[1];
  const conosciuto = ({ radice }: Termine) => voci.some((x) => contiene(x.domanda, radice) || contiene(x.categoria, radice) || contiene(x.risposta, radice));
  const noti = termini.filter(conosciuto);
  // un concetto che nessuna FAQ tratta ("pranzo", "albergo"): le FAQ non rispondono, meglio dirlo
  if (!noti.length || termini.some((x) => x.concetto && !DOCUMENTI.has(x.concetto) && !AZIONI.has(x.concetto) && !conosciuto(x))) return [];
  const copertura = noti.length / termini.length;
  // le parole rare ("CUP", "HappySign", "mandato") contano piu' di quelle presenti ovunque ("rimborso", "missione")
  const rarita = new Map(noti.map(({ radice }) => {
    const quante = voci.filter((x) => contiene(x.domanda, radice) || contiene(x.categoria, radice) || contiene(x.risposta, radice)).length;
    return [radice, Math.log(1 + voci.length / quante)];
  }));
  const pesoTotale = [...rarita.values()].reduce((a, b) => a + b, 0);
  const uguale = confronto(domanda);
  return voci
    .map((x) => {
      const stessoTipo = !!tipoDomanda && x.testoDomanda.startsWith(`${tipoDomanda} `);
      if (x.testoDomanda && x.testoDomanda === uguale) return { f: x.f, punti: 2, inDomanda: noti.length, copertura: 1, stessoTipo: true, precisione: 1, base: 2 };
      let somma = 0;
      let inDomanda = 0;
      for (const { radice } of noti) {
        const peso = rarita.get(radice)!;
        if (contiene(x.domanda, radice)) {
          somma += 3 * peso;
          inDomanda++;
        } else somma += (contiene(x.categoria, radice) ? 2 : contiene(x.risposta, radice) ? 1 : 0) * peso;
      }
      // precisione: quanta parte della domanda della FAQ e' coperta (a parita', la FAQ piu' mirata)
      const base = somma / (3 * pesoTotale);
      return { f: x.f, punti: base + (stessoTipo ? 0.15 : 0), base, inDomanda, copertura, stessoTipo, precisione: inDomanda / Math.max(1, x.domanda.length) };
    })
    .filter((x) => x.punti > 0)
    .sort((a, b) => b.punti - a.punti || b.inDomanda - a.inDomanda || +b.stessoTipo - +a.stessoTipo || b.precisione - a.precisione);
}

/** Soglie: risposta sicura e alternative da proporre quando non lo e'. */
const SICURA = 0.6;
const POSSIBILE = 0.34;

/**
 * Risposta dalle FAQ solo se una FAQ e' chiaramente la migliore; se piu' FAQ si equivalgono chiede quale
 * (pulsanti con le domande). Null se nessuna e' abbastanza vicina: meglio chiedere che rispondere a caso.
 */
export function cercaFaq(domanda: string, faq: Faq[], t: Traduci): RispostaLocale | null {
  const punteggi = punteggiFaq(domanda, faq);
  const [primo, secondo] = punteggi;
  if (!primo || primo.punti < POSSIBILE) return null;
  const titolo = (f: Faq) => (f.anomalia ?? '').trim();
  // sicura: la domanda esatta, oppure una FAQ vicina e chiaramente migliore delle altre (piu' punti o piu' parole nella domanda)
  const chiara = primo.punti >= 2 || primo.punti >= SICURA && (!secondo || secondo.punti < POSSIBILE
    || primo.copertura >= 0.5 && (secondo.punti <= primo.punti - 0.2 || primo.inDomanda > secondo.inDomanda
      || Math.abs(secondo.base - primo.base) < 0.01 && secondo.inDomanda === primo.inDomanda
        && (primo.stessoTipo && !secondo.stessoTipo || primo.precisione >= secondo.precisione + 0.3)));
  if (chiara) {
    const vicine = punteggi.slice(1).filter((x) => x.punti >= POSSIBILE).slice(0, 2).map((x) => titolo(x.f));
    return {
      testo: `${t('assistente.locale.faq-trovata')}\n\n**${titolo(primo.f)}**\n\n${riassunto(primo.f.risposta ?? '')}`,
      azioni: [pagina('faq')],
      suggerimenti: vicine,
    };
  }
  const alternative = punteggi.filter((x) => x.punti >= Math.max(POSSIBILE, primo.punti - 0.35)).slice(0, 4).map((x) => titolo(x.f));
  return { testo: t('assistente.locale.faq-scegli'), azioni: [], suggerimenti: alternative };
}

function riassunto(testo: string): string {
  const pulito = testo.replace(/\s*Linee guida\s*§\s*[\d.]+\s*$/, '').replace(/\s+/g, ' ').trim();
  return pulito.length > 700 ? `${pulito.slice(0, 700).replace(/\s+\S*$/, '')}…` : pulito;
}

// ---------------------------------------------------------------------------------------------------------------
// Nuovo ordine: dati dalla frase e domande per quelli che mancano
// ---------------------------------------------------------------------------------------------------------------

/** Campo interno della proposta in preparazione: giorni senza mese ("10-12"), da chiarire. */
const GIORNI = '_giorni';

/** Chiede cio' che manca; quando c'e' tutto propone il nuovo ordine compilato. */
function flussoOrdine(dati: PropostaOrdine, t: Traduci, oggi: Date): RispostaLocale {
  const p = { ...dati };
  const contesto = (proposta: PropostaOrdine): ContestoAssistente => ({ tipo: 'ordine', proposta });
  if (!p['destinazione']) {
    return { testo: t('assistente.locale.ordine.destinazione'), azioni: [], contesto: contesto(p) };
  }
  if (p[GIORNI]) {
    // "dal 10 al 12" senza mese: si chiede il mese, proponendo i due mesi possibili
    const [g1, g2] = p[GIORNI].split('-').map(Number);
    delete p[GIORNI];
    const scelte = mesiPossibili(g1, g2, oggi).map(([a, b]) => t('assistente.locale.ordine.date-scelta', { inizio: dataBreve(a), fine: dataBreve(b) }));
    if (scelte.length) return { testo: t('assistente.locale.ordine.mese', { inizio: g1, fine: g2 }), azioni: [], suggerimenti: scelte, contesto: contesto(p) };
  }
  if (!p['dataInizioMissione'] || !p['dataFineMissione']) {
    return { testo: t('assistente.locale.ordine.date', { destinazione: p['destinazione'] }), azioni: [], contesto: contesto(p) };
  }
  const inizio = p['dataInizioMissione'].slice(0, 10);
  const fine = p['dataFineMissione'].slice(0, 10);
  if (fine < inizio || inizio < iso(oggi)) {
    const corretta = { ...p };
    delete corretta['dataInizioMissione'];
    delete corretta['dataFineMissione'];
    const chiave = fine < inizio ? 'assistente.locale.ordine.date-invertite' : 'assistente.locale.ordine.date-passate';
    return { testo: t(chiave, { inizio: dataBreve(inizio), fine: dataBreve(fine) }), azioni: [], contesto: contesto(corretta) };
  }
  if (!p['tipoMissione']) {
    return {
      testo: t('assistente.locale.ordine.tipo', { destinazione: p['destinazione'] }),
      azioni: [],
      suggerimenti: [t('assistente.locale.scelte.italia'), t('assistente.locale.scelte.estero')],
      contesto: contesto(p),
    };
  }
  const riepilogo = t(p['tipoMissione'] === 'E' ? 'assistente.locale.ordine.pronto-estero' : 'assistente.locale.ordine.pronto',
    { destinazione: p['destinazione'], inizio: dataBreve(inizio), fine: dataBreve(fine) });
  const oggetto = p['oggetto'] ? `\n\n${t('assistente.locale.ordine.oggetto', { oggetto: p['oggetto'] })}` : '';
  return {
    testo: `${riepilogo}${oggetto}\n\n${t('assistente.locale.ordine.correggi')}`,
    azioni: [{ tipo: 'proposta-ordine', pagina: 'nuovo-ordine', dati: p }],
    contesto: contesto(p),
  };
}

/** Le prossime due date possibili per "dal g1 al g2" senza mese. */
function mesiPossibili(g1: number, g2: number, oggi: Date): [string, string][] {
  const scelte: [string, string][] = [];
  for (let k = 0; k < 4 && scelte.length < 2; k++) {
    const mese = new Date(oggi.getFullYear(), oggi.getMonth() + k, 1);
    const a = new Date(mese.getFullYear(), mese.getMonth(), g1);
    const b = new Date(mese.getFullYear(), mese.getMonth(), g2);
    if (a.getMonth() !== mese.getMonth() || b.getMonth() !== mese.getMonth() || b < a || iso(a) < iso(oggi)) continue;
    scelte.push([iso(a), iso(b)]);
  }
  return scelte;
}

/** Capoluoghi italiani e localita' frequenti: missione in Italia senza chiederlo. */
const ITALIA = new Set((
  'agrigento,alessandria,ancona,aosta,arezzo,ascoli piceno,asti,avellino,bari,barletta,belluno,' +
  'benevento,bergamo,biella,bologna,bolzano,brescia,brindisi,cagliari,caltanissetta,campobasso,caserta,' +
  'catania,catanzaro,chieti,como,cosenza,cremona,crotone,cuneo,enna,fermo,ferrara,firenze,foggia,forli,' +
  'frosinone,genova,gorizia,grosseto,imperia,isernia,l\'aquila,la spezia,latina,lecce,lecco,livorno,lodi,' +
  'lucca,macerata,mantova,massa,matera,messina,milano,modena,monza,napoli,novara,nuoro,oristano,padova,' +
  'palermo,parma,pavia,perugia,pesaro,pescara,piacenza,pisa,pistoia,pordenone,potenza,prato,ragusa,' +
  'ravenna,reggio calabria,reggio emilia,rieti,rimini,roma,rovigo,salerno,sassari,savona,siena,siracusa,' +
  'sondrio,taranto,teramo,terni,torino,trapani,trento,treviso,trieste,udine,urbino,varese,venezia,' +
  'verbania,vercelli,verona,vibo valentia,vicenza,viterbo,frascati,ispra,ostia,fiumicino,portici,' +
  'pozzuoli,ercolano,capri,ischia,assisi,sanremo,italia'
).split(','));
/** Paesi e citta' estere frequenti: missione all'estero senza chiederlo. */
const ESTERO = new Set((
  'francia,germania,spagna,portogallo,belgio,olanda,paesi bassi,lussemburgo,svizzera,austria,' +
  'regno unito,inghilterra,irlanda,scozia,danimarca,svezia,norvegia,finlandia,islanda,polonia,grecia,' +
  'croazia,slovenia,ungheria,romania,bulgaria,repubblica ceca,slovacchia,malta,cipro,estonia,lettonia,' +
  'lituania,serbia,albania,turchia,russia,ucraina,stati uniti,usa,america,canada,messico,brasile,' +
  'argentina,cile,cina,giappone,india,corea,australia,egitto,marocco,tunisia,israele,sudafrica,parigi,' +
  'lione,marsiglia,nizza,strasburgo,bordeaux,tolosa,berlino,monaco di baviera,francoforte,amburgo,' +
  'colonia,bonn,stoccarda,heidelberg,madrid,barcellona,siviglia,valencia,lisbona,bruxelles,' +
  'anversa,lovanio,amsterdam,rotterdam,leida,ginevra,zurigo,berna,basilea,losanna,vienna,salisburgo,' +
  'innsbruck,londra,oxford,cambridge,manchester,edimburgo,dublino,copenaghen,stoccolma,oslo,helsinki,' +
  'varsavia,cracovia,atene,praga,budapest,bucarest,sofia,zagabria,lubiana,belgrado,tirana,istanbul,' +
  'ankara,mosca,kiev,new york,washington,boston,chicago,san francisco,los angeles,toronto,montreal,' +
  'citta del messico,rio de janeiro,san paolo,buenos aires,pechino,shanghai,tokyo,nuova delhi,seul,' +
  'sydney,melbourne,il cairo,cairo,tel aviv,gerusalemme,abroad'
).split(','));

/** Missione in Italia o all'estero dal nome della destinazione, se e' noto. */
function tipoDaLuogo(luogo: string): 'I' | 'E' | null {
  const n = normalizza(luogo);
  const prime = n.split(' ');
  const candidati = [n, prime.slice(0, 2).join(' '), prime[0]];
  if (candidati.some((x) => ITALIA.has(x))) return 'I';
  if (candidati.some((x) => ESTERO.has(x))) return 'E';
  return null;
}

/** Parole che non sono una destinazione anche se vengono dopo "a", "per", "in". */
const NON_LUOGO = new Set(('un uno una il lo la l i gli le me te noi voi lui lei che quale questo questa missione missioni ordine ' +
  'ordini trasferta convegno riunione corso congresso seminario meeting lavoro favore piacere nuovo nuova data date giorno ' +
  'giorni partire tempo the my order mission business work sede ufficio casa italia estero italy abroad attesa stato lavorazione ' +
  'totale firma bozza tutto tutti quelli quelle anno').split(' '));
/** Parole che chiudono il nome della destinazione. */
const FINE_LUOGO = /^(dal|dalla|dai|da|il|lo|la|per|con|nel|nella|tra|fra|from|on|the|e|ed|and|entro|oggi|domani|dopodomani|in|a|al|alla|missione|estero|italia|presso)$/;

/** Destinazione dopo "a", "per", "in", "verso", "presso" o "destinazione", con o senza maiuscola. */
function destinazioneDi(domanda: string): string | null {
  const parti = domanda.replace(/[’`]/g, "'").split(/\s+/);
  for (let i = 0; i < parti.length; i++) {
    const prima = normalizza(parti[i]).replace(/[^a-z]/g, '');
    if (!/^(a|ad|per|in|verso|presso|destinazione|destination|to)$/.test(prima)) continue;
    const luogo: string[] = [];
    for (let j = i + 1; j < parti.length && luogo.length < 4; j++) {
      const grezza = parti[j].replace(/[.,;:!?()"]/g, '');
      const n = normalizza(grezza);
      if (!grezza || /\d/.test(grezza) || luogo.length && FINE_LUOGO.test(n)) break;
      // non un luogo: parole comuni e verbi all'infinito ("a inviare", "per chiedere")
      if (!luogo.length && (NON_LUOGO.has(n) || /^[a-z]{3,}(are|ere|ire)$/.test(n) && !ITALIA.has(n) && !ESTERO.has(n))) break;
      luogo.push(grezza);
      if (/[.,;:!?]$/.test(parti[j])) break;
    }
    while (luogo.length && /^(di|del|della|sul|sulla)$/i.test(luogo[luogo.length - 1])) luogo.pop();
    if (luogo.length) return maiuscole(luogo.join(' '));
  }
  return null;
}

function maiuscole(testo: string): string {
  return testo
    .split(' ')
    .map((p, i) => (i > 0 && /^(di|del|della|sul|sulla|de|la)$/i.test(p) ? p.toLowerCase() : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(' ');
}

/**
 * Dati del nuovo ordine da una frase: destinazione, date, Italia o estero, oggetto. Con `rispostaDestinazione` (manca la
 * destinazione e la frase risponde alla domanda) anche una frase corta senza preposizione, come "Milano", e' la destinazione.
 */
export function analizzaOrdine(domanda: string, oggi = new Date(), rispostaDestinazione = false): PropostaOrdine {
  const p: PropostaOrdine = {};
  const testo = normalizza(domanda).replace(/[’`]/g, "'");
  let luogo = destinazioneDi(domanda);
  if (!luogo && rispostaDestinazione) {
    // "Roma", "Roma dal 10/03 al 12/03": le parole prima delle date
    const corta = domanda.trim().split(/\s+(?=(?:dal|dalla|il|da|from|on|tra|fra)\b|\d)/i)[0].replace(/[.,;!?]+$/, '');
    const n = normalizza(corta);
    if (corta && corta.split(/\s+/).length <= 4 && !/\d/.test(corta) && !DOMANDA.test(n) && !terminiDi(n).some((x) => x.concetto)
      && !NON_LUOGO.has(n) && !VUOTE.has(n) && !SALUTO.test(n)) {
      luogo = maiuscole(corta);
    }
  }
  if (luogo) p['destinazione'] = luogo;
  if (/\b(estero|estera|all'estero|abroad|foreign)\b/.test(testo)) p['tipoMissione'] = 'E';
  else if (/\b(italia|italy|nazionale)\b/.test(testo)) p['tipoMissione'] = 'I';
  else if (luogo) {
    // destinazione nota: Italia o estero senza chiederlo
    const tipo = tipoDaLuogo(luogo);
    if (tipo) p['tipoMissione'] = tipo;
  }

  const date = dateDaTesto(testo, oggi);
  if (date && 'giorni' in date) p[GIORNI] = `${date.giorni[0]}-${date.giorni[1]}`;
  else if (date) {
    const inizio = date.date[0];
    let fine = date.date[1];
    // "il 10 marzo per 3 giorni"
    const durata = /\bper (\d{1,2}|un|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci) (?:giorn[oi]|days?)\b/.exec(testo);
    const numeri: Record<string, number> = { un: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10 };
    const giorni = durata ? (numeri[durata[1]] ?? +durata[1]) : 0;
    if (giorni > 0 && inizio === fine) {
      const d = new Date(+inizio.slice(0, 4), +inizio.slice(5, 7) - 1, +inizio.slice(8, 10) + giorni - 1);
      fine = iso(d);
    }
    // "dalle 9 alle 18", "partenza alle 7", "rientro alle 20"
    const ora = (h?: string, m?: string) => (h !== undefined && +h <= 23 ? `${h.padStart(2, '0')}:${(m ?? '00').padEnd(2, '0')}` : null);
    const orario = /\bdalle\s+(\d{1,2})(?:[:.](\d{2}))?\s+alle\s+(\d{1,2})(?:[:.](\d{2}))?\b/.exec(testo);
    const partenza = /\b(?:partenza|parto|partire|inizio)\s+(?:alle|ore|at)\s+(\d{1,2})(?:[:.](\d{2}))?\b/.exec(testo);
    const rientro = /\b(?:rientro|ritorno|torno|fine)\s+(?:alle|ore|at)\s+(\d{1,2})(?:[:.](\d{2}))?\b/.exec(testo);
    const oraInizio = ora(orario?.[1] ?? partenza?.[1], orario?.[2] ?? partenza?.[2]) ?? '08:00';
    const oraFine = ora(orario?.[3] ?? rientro?.[1], orario?.[4] ?? rientro?.[2]) ?? '19:00';
    p['dataInizioMissione'] = `${inizio}T${oraInizio}`;
    p['dataFineMissione'] = `${fine}T${oraFine}`;
  }
  const oggetto = /\b(convegno|riunione|corso|congresso|seminario|meeting|workshop|conferenza|audit|sopralluogo)\b[^.,;]*/i.exec(domanda);
  if (oggetto) p['oggetto'] = oggetto[0].replace(/\s+(dal|il|a|ad|in|per|da|from)\s+(\d.*|[A-ZÀ-Ý].*)$/, '').trim();
  return p;
}

/**
 * Proposta di ordine da una frase completa come "ordine per Milano dal 10/03 al 12/03": destinazione, date (anno
 * futuro se manca), Italia o estero (Italia se non indicato) e oggetto. Null se non c'e' nulla da precompilare.
 */
export function propostaDaTesto(domanda: string, oggi = new Date()): PropostaOrdine | null {
  const p = analizzaOrdine(domanda, oggi);
  delete p[GIORNI];
  if (p['destinazione'] && !p['tipoMissione']) p['tipoMissione'] = 'I';
  return p['destinazione'] || p['dataInizioMissione'] ? p : null;
}

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Date AAAA-MM-GG [inizio, fine] (anno mancante: il primo futuro), oppure i soli giorni se manca il mese. */
function dateDaTesto(testo: string, oggi: Date): { date: [string, string] } | { giorni: [number, number] } | null {
  const data = (g: number, m: number, a?: number): string | null => {
    if (m < 1 || m > 12 || g < 1 || g > 31) return null;
    let anno = a ? (a < 100 ? 2000 + a : a) : oggi.getFullYear();
    if (!a && iso(new Date(anno, m - 1, g)) < iso(oggi)) anno++;
    const d = new Date(anno, m - 1, g);
    return d.getMonth() === m - 1 ? iso(d) : null;
  };
  // oggi, domani, dopodomani (un giorno, o "da domani a dopodomani")
  const relativi: Record<string, number> = { oggi: 0, today: 0, domani: 1, tomorrow: 1, dopodomani: 2 };
  const rel = [...testo.matchAll(/\b(oggi|today|domani|tomorrow|dopodomani)\b/g)].map((m) => relativi[m[1]]);
  if (rel.length) {
    const giorno = (k: number) => iso(new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() + k));
    return { date: [giorno(rel[0]), giorno(rel[rel.length - 1])] };
  }
  // lunedi, "da lunedi a mercoledi": il prossimo giorno con quel nome (dopo oggi)
  const settimana = ['domenica', 'lunedi', 'martedi', 'mercoledi', 'giovedi', 'venerdi', 'sabato'];
  const settimanaEn = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const nomiGiorni = [...settimana, ...settimanaEn].join('|');
  const trovatiGiorni = [...testo.matchAll(new RegExp(`\\b(${nomiGiorni})\\b`, 'g'))].map((m) => settimana.indexOf(m[1]) >= 0 ? settimana.indexOf(m[1]) : settimanaEn.indexOf(m[1]));
  if (trovatiGiorni.length && !/\d{1,2}[/.-]\d{1,2}/.test(testo)) {
    const prossima = /\b(settimana prossima|prossima settimana|next week)\b/.test(testo);
    const dopo = (base: Date, giorno: number, ancheOggi: boolean) => {
      let delta = (giorno - base.getDay() + 7) % 7;
      if (delta === 0 && !ancheOggi) delta = 7;
      return new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta);
    };
    let primo = dopo(oggi, trovatiGiorni[0], false);
    if (prossima) {
      const lunediProssimo = dopo(oggi, 1, false);
      primo = dopo(lunediProssimo, trovatiGiorni[0], true);
    }
    const ultimo = trovatiGiorni.length > 1 ? dopo(primo, trovatiGiorni[trovatiGiorni.length - 1], true) : primo;
    return { date: [iso(primo), iso(ultimo)] };
  }
  // dal 10/03(/2027) al 12/03(/2027)
  const numeri = /(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\D+?(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?/.exec(testo);
  if (numeri) {
    const a = data(+numeri[1], +numeri[2], numeri[3] ? +numeri[3] : undefined);
    const b = data(+numeri[4], +numeri[5], numeri[6] ? +numeri[6] : numeri[3] ? +numeri[3] : undefined);
    if (a && b) return { date: [a, b < a && !numeri[6] ? (data(+numeri[4], +numeri[5], +a.slice(0, 4) + 1) ?? b) : b] };
  }
  // il 10/03(/2027): un giorno solo
  const una = /\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/.exec(testo);
  if (una) {
    const a = data(+una[1], +una[2], una[3] ? +una[3] : undefined);
    if (a) return { date: [a, a] };
  }
  // dal 10 al 12 marzo (2027) / dal 30 marzo al 2 aprile
  const mesi = [...MESI, ...MESI_EN].join('|');
  const mese = (nome: string) => MESI.indexOf(nome) + 1 || MESI_EN.indexOf(nome) + 1;
  const intervallo = new RegExp(`(\\d{1,2})(?:\\s+(${mesi}))?\\s+(?:al|-|a|to)\\s+(\\d{1,2})\\s+(${mesi})(?:\\s+(\\d{4}))?`).exec(testo);
  if (intervallo) {
    const meseFine = mese(intervallo[4]);
    const meseInizio = intervallo[2] ? mese(intervallo[2]) : meseFine;
    const anno = intervallo[5] ? +intervallo[5] : undefined;
    const a = data(+intervallo[1], meseInizio, anno);
    const b = data(+intervallo[3], meseFine, anno ?? (a ? +a.slice(0, 4) : undefined));
    if (a && b) return { date: [a, b] };
  }
  // dal 10 al 12: senza mese vale il mese detto ("del prossimo mese", "di questo mese"), altrimenti si chiede
  const soloGiorni = /\b(?:dal|from)\s+(\d{1,2})\s+(?:al|to)\s+(\d{1,2})\b/.exec(testo);
  if (soloGiorni) {
    const g1 = +soloGiorni[1];
    const g2 = +soloGiorni[2];
    const prossimo = /\b(prossimo mese|mese prossimo|next month)\b/.test(testo);
    const questo = /\b(questo mese|mese corrente|this month)\b/.test(testo);
    if (!prossimo && !questo) return { giorni: [g1, g2] };
    const base = new Date(oggi.getFullYear(), oggi.getMonth() + (prossimo ? 1 : 0), 1);
    const a = data(g1, base.getMonth() + 1, base.getFullYear());
    const b = data(g2, base.getMonth() + 1, base.getFullYear());
    if (a && b) return { date: [a, b] };
  }
  // il 10 marzo: un giorno solo
  const giorno = new RegExp(`\\b(\\d{1,2})\\s+(${mesi})(?:\\s+(\\d{4}))?`).exec(testo);
  if (giorno) {
    const a = data(+giorno[1], mese(giorno[2]), giorno[3] ? +giorno[3] : undefined);
    if (a) return { date: [a, a] };
  }
  return null;
}

/** "2027-03-10T08:00" o "2027-03-10..." -> "10/03/2027". */
function dataBreve(valore?: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(valore ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : (valore ?? '');
}
