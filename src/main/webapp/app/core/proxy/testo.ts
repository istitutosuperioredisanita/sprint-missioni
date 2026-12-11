/** Testo per le ricerche: minuscolo, senza accenti e con gli spazi ridotti a uno. */
export function normalizzaTesto(testo: string | null | undefined): string {
  return (testo ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

/** Caratteri minimi per cercare un dipendente: si cerca gia' dalla prima lettera (come nel server). */
export const MINIMO_CARATTERI_RICERCA = 1;

/** Le parole di questa lunghezza o piu' si cercano ovunque (cognome, nome, uid, matricola); le piu' corte solo all'inizio di cognome o nome. */
const LUNGHEZZA_PAROLA_LIBERA = 3;

/**
 * True se la persona corrisponde a tutte le parole scritte, in qualsiasi ordine: le parole di 3 lettere o piu' possono
 * stare ovunque in cognome, nome, uid o matricola; quelle di 1-2 lettere devono iniziare una parola di cognome o nome.
 */
export function corrisponde(persona: { uid?: string | null; cognome?: string | null; nome?: string | null; matricola?: string | null }, ricerca: string): boolean {
  const parole = normalizzaTesto(ricerca).split(' ').filter(Boolean);
  if (!parole.length) return false;
  const nome = normalizzaTesto(`${persona.cognome ?? ''} ${persona.nome ?? ''}`).split(/[^a-z0-9]+/).filter(Boolean);
  const testo = normalizzaTesto(`${persona.cognome ?? ''} ${persona.nome ?? ''} ${persona.uid ?? ''} ${persona.matricola ?? ''}`);
  return parole.every((p) => (p.length >= LUNGHEZZA_PAROLA_LIBERA ? testo.includes(p) : nome.some((n) => n.startsWith(p))));
}
