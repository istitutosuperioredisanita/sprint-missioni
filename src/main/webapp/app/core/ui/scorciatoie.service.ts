import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';

/** Elemento visibile e attivo con l'attributo data-scorciatoia indicato (il primo nella pagina). */
function bersaglio(doc: Document, nome: string): HTMLElement | null {
  for (const el of Array.from(doc.querySelectorAll<HTMLElement>(`[data-scorciatoia="${nome}"]`))) {
    if (el.getClientRects().length === 0) continue;
    if ((el as HTMLButtonElement | HTMLInputElement).disabled) continue;
    return el;
  }
  return null;
}

/** Il tasto arriva da un campo in cui si scrive (dove "/" e' un carattere come un altro). */
function inScrittura(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.isContentEditable || !!t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
}

/**
 * Scorciatoie da tastiera di tutta l'applicazione:
 * - Ctrl+S (Cmd+S su Mac): preme il pulsante di salvataggio della pagina (data-scorciatoia="salva"), anche dentro un
 *   campo; nelle pagine senza salvataggio non fa nulla (niente "Salva pagina con nome" del browser);
 * - "/": porta il fuoco sul campo di ricerca della pagina (data-scorciatoia="cerca"), se non si sta gia' scrivendo.
 * Con una finestra di dialogo aperta le scorciatoie non agiscono sulla pagina sotto. Si crea all'avvio (app.config.ts).
 */
@Injectable({ providedIn: 'root' })
export class ScorciatoieService {
  private readonly doc = inject(DOCUMENT);

  constructor() {
    this.doc.addEventListener('keydown', (e) => this.tasto(e));
  }

  private tasto(e: KeyboardEvent): void {
    if (e.defaultPrevented || e.isComposing) return;
    const finestraAperta = !!this.doc.querySelector('cdk-dialog-container');
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (finestraAperta || e.repeat) return;
      bersaglio(this.doc, 'salva')?.click();
      return;
    }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !finestraAperta && !inScrittura(e.target)) {
      const campo = bersaglio(this.doc, 'cerca');
      if (!campo) return;
      e.preventDefault();
      campo.focus();
      if (campo instanceof HTMLInputElement && campo.type !== 'number') campo.select();
    }
  }
}
