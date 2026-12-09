/**
 * Numero scritto in un input type="number", letto dall'evento 'input' (campo vuoto o non valido: null).
 * Serve dove all'input segue un'altra azione e non si vuole dipendere dall'ordine con cui il campo
 * dei signal forms aggiorna il modello.
 */
export function numeroDa(evento: Event): number | null {
  const n = (evento.target as HTMLInputElement | null)?.valueAsNumber;
  return n === undefined || Number.isNaN(n) ? null : n;
}
