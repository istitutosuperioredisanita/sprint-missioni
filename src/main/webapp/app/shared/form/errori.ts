import { FieldTree } from '@angular/forms/signals';

/**
 * Tipo del primo errore di validazione di un campo dei signal forms ('required', 'minLength', 'pattern', ...),
 * o null se il campo e' valido: i template lo usano in uno @switch per scegliere il messaggio da mostrare.
 */
export function primoErrore(campo: FieldTree<unknown>): string | null {
  return campo().errors()[0]?.kind ?? null;
}
