// useGrouping 'always' (Intl.NumberFormat v3, nei browser attuali) non e' ancora nei tipi di TypeScript usati qui
const EURO = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' as unknown as boolean });

/**
 * Importo in euro nel formato italiano, uguale in tutte le pagine: "1.234,50 €". Il separatore delle migliaia c'e'
 * anche sotto i 10.000 (con le regole predefinite dell'italiano "1234,50 €" restava senza punto).
 * Senza un importo: 0,00 €, oppure null con `vuotoSeAssente` (voci che non si mostrano).
 */
export function formattaEuro(v: unknown): string;
export function formattaEuro(v: unknown, vuotoSeAssente: true): string | null;
export function formattaEuro(v: unknown, vuotoSeAssente = false): string | null {
  if (vuotoSeAssente && (v === null || v === undefined || v === '')) return null;
  return EURO.format(Number(v) || 0);
}

/** Testo senza maiuscole ne' accenti, per confrontare quello che si cerca con quello che si mostra. */
export function normalizza(testo: string): string {
  return testo.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Pezzo di testo da mostrare, evidenziato se corrisponde alla ricerca. */
export interface Segmento {
  testo: string;
  trovato: boolean;
}

/**
 * Divide il testo nei pezzi che corrispondono alle parole cercate e in quelli che non corrispondono.
 * Il confronto ignora maiuscole e accenti; i pezzi restano quelli del testo originale (niente HTML).
 */
export function segmenti(testo: string, parole: string[]): Segmento[] {
  if (!testo || parole.length === 0) return [{ testo, trovato: false }];
  // la normalizzazione toglie solo i segni diacritici: si lavora carattere per carattere
  const caratteri = [...testo];
  const normalizzati = caratteri.map((c) => normalizza(c));
  const piatto = normalizzati.join('');
  // da posizione nel testo normalizzato a indice del carattere originale
  const origine: number[] = [];
  normalizzati.forEach((n, i) => {
    origine.push(...new Array<number>(n.length).fill(i));
  });
  const segnati = new Array<boolean>(caratteri.length).fill(false);
  for (const parola of parole) {
    let da = piatto.indexOf(parola);
    while (da >= 0) {
      for (let k = da; k < da + parola.length; k++) segnati[origine[k]] = true;
      da = piatto.indexOf(parola, da + parola.length);
    }
  }
  const risultato: Segmento[] = [];
  caratteri.forEach((c, i) => {
    const ultimo = risultato[risultato.length - 1];
    if (ultimo && ultimo.trovato === segnati[i]) ultimo.testo += c;
    else risultato.push({ testo: c, trovato: segnati[i] });
  });
  return risultato;
}
