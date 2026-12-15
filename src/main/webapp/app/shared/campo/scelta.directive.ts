import { afterRenderEffect, Directive, ElementRef, inject, input, OnDestroy, output, signal } from '@angular/core';

/**
 * Select nativa di Bootstrap Italia (.form-select) con valori di qualsiasi tipo (numeri, codici, oggetti), come la
 * mat-select di prima: `<select appCampo [appScelta]="valore" (sceltaChange)="...">` con le opzioni
 * `<option [appOpzione]="v">`. Senza un'opzione corrispondente al valore la select resta vuota.
 */
@Directive({
  selector: 'select[appScelta]',
  host: { '(change)': 'cambiato()' },
})
export class SceltaDirective<T = unknown> {
  private readonly select = inject<ElementRef<HTMLSelectElement>>(ElementRef).nativeElement;
  /** Valore scelto. */
  readonly appScelta = input<T>(undefined as T);
  /** Nuovo valore scelto dall'utente (lo stesso oggetto dato all'opzione). */
  readonly sceltaChange = output<T>();

  private readonly opzioni = new Map<HTMLOptionElement, () => unknown>();
  private readonly versione = signal(0);

  constructor() {
    // dopo ogni disegno: le opzioni possono arrivare dopo il valore (elenchi caricati dal server)
    afterRenderEffect(() => {
      const valore = this.appScelta();
      this.versione();
      this.seleziona(valore);
    });
  }

  registra(opzione: HTMLOptionElement, valore: () => unknown): void {
    this.opzioni.set(opzione, valore);
    this.versione.update((v) => v + 1);
  }

  rimuovi(opzione: HTMLOptionElement): void {
    this.opzioni.delete(opzione);
    this.versione.update((v) => v + 1);
  }

  /** Ricalcola la scelta (un'opzione ha cambiato valore). */
  aggiorna(): void {
    this.versione.update((v) => v + 1);
  }

  private seleziona(valore: unknown): void {
    const indice = Array.from(this.select.options).findIndex((o) => this.opzioni.has(o) && this.opzioni.get(o)!() === valore);
    if (this.select.selectedIndex !== indice) this.select.selectedIndex = indice;
  }

  protected cambiato(): void {
    const opzione = this.select.selectedOptions[0];
    if (opzione && this.opzioni.has(opzione)) this.sceltaChange.emit(this.opzioni.get(opzione)!() as T);
  }
}

/** Opzione di una select con appScelta: il valore puo' essere di qualsiasi tipo. */
@Directive({ selector: 'option[appOpzione]' })
export class OpzioneDirective implements OnDestroy {
  private readonly scelta = inject<SceltaDirective>(SceltaDirective, { optional: true });
  private readonly opzione = inject<ElementRef<HTMLOptionElement>>(ElementRef).nativeElement;
  readonly appOpzione = input<unknown>(undefined);

  constructor() {
    this.scelta?.registra(this.opzione, () => this.appOpzione());
    afterRenderEffect(() => {
      this.appOpzione();
      this.scelta?.aggiorna();
    });
  }

  ngOnDestroy(): void {
    this.scelta?.rimuovi(this.opzione);
  }
}
