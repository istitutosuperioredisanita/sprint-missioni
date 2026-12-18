import { FieldTree } from '@angular/forms/signals';

/**
 * Tipo del primo errore di validazione di un campo dei signal forms ('required', 'minLength', 'pattern', ...),
 * o null se il campo e' valido: i template lo usano in uno @switch per scegliere il messaggio da mostrare.
 */
export function primoErrore(campo: FieldTree<unknown>): string | null {
  return campo().errors()[0]?.kind ?? null;
}

/**
 * Numero scritto in un input type="number", letto dall'evento 'input' (campo vuoto o non valido: null).
 * Serve dove all'input segue un'altra azione e non si vuole dipendere dall'ordine con cui il campo
 * dei signal forms aggiorna il modello.
 */
export function numeroDa(evento: Event): number | null {
  const n = (evento.target as HTMLInputElement | null)?.valueAsNumber;
  return n === undefined || Number.isNaN(n) ? null : n;
}
