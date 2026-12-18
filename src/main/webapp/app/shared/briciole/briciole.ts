/** Una voce delle briciole di pane: testo (chiave di traduzione) e indirizzo #/... */
export interface Briciola {
  chiave: string;
  link: string;
}

const ELENCO_ORDINI: Briciola = { chiave: 'global.menu.account.elenco-ordini-missione', link: '#/elenco-ordini-missione' };
const ELENCO_RIMBORSI: Briciola = { chiave: 'global.menu.account.elenco-rimborsi-missione', link: '#/elenco-rimborsi-missione' };

/** Pagine collegate a un documento (mezzi, anticipo, dettagli di spesa): percorso, documento padre e suo indirizzo. */
const SOTTOPAGINE: [RegExp, Briciola, string, string][] = [
  [/^\/ordine-missione\/(?:taxi|autoNoleggio|autoPropria|richiesta-anticipo|ordine-missione-dettagli)\/(\d+)/, ELENCO_ORDINI, 'ordine-missione.title', '#/ordine-missione/'],
  [/^\/rimborso-missione\/rimborso-missione-dettagli\/(\d+)/, ELENCO_RIMBORSI, 'rimborso-missione.title', '#/rimborso-missione/'],
];

/**
 * Voci intermedie delle briciole di pane fra "Home" e la pagina corrente, ricavate dall'indirizzo:
 * documento -> elenco dei documenti; mezzo, anticipo o dettagli di spesa -> elenco e documento.
 */
export function vociIntermedie(percorso: string): Briciola[] {
  for (const [re, elenco, chiaveDocumento, base] of SOTTOPAGINE) {
    const m = re.exec(percorso);
    if (m) return [elenco, { chiave: chiaveDocumento, link: base + m[1] }];
  }
  if (/^\/(?:ordine-missione|annullamento-ordine-missione)(?:\/|$)/.test(percorso)) return [ELENCO_ORDINI];
  if (/^\/(?:rimborso-missione|annullamento-rimborso-missione)(?:\/|$)/.test(percorso)) return [ELENCO_RIMBORSI];
  return [];
}

/** Pagine senza briciole di pane: home, login, uscita, errori. */
export function senzaBriciole(percorso: string): boolean {
  return percorso === '' || percorso === '/' || /^\/(?:login|logout|error|accessdenied)(?:\/|$)/.test(percorso);
}
