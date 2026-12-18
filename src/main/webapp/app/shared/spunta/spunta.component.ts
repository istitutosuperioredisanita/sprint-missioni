import { booleanAttribute, ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { FormCheckboxControl } from '@angular/forms/signals';

let progressivo = 0;

/** Evento emesso al cambio, con la stessa forma di MatCheckboxChange usata nei template (`$event.checked`). */
export interface SpuntaCambio {
  checked: boolean;
}

/**
 * Casella di spunta di Bootstrap Italia (`.form-check`), con l'interfaccia di `mat-checkbox` usata nell'applicazione:
 *   <app-spunta [checked]="…" [disabled]="…" (cambio)="…($event.checked)">Testo</app-spunta>
 *   <app-spunta [formField]="modulo.campo">Testo</app-spunta>          signal forms (FormCheckboxControl)
 * Il testo e' l'etichetta del campo (`<label for>`); `data-testid` va sull'elemento, l'input e' al suo interno.
 */
@Component({
  selector: 'app-spunta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'spunta', '[class.spunta--disabilitata]': 'disabled()' },
  template: `
    <div class="form-check">
      <input type="checkbox" [id]="id" [checked]="checked()" [disabled]="disabled()" (change)="cambia($event)" (blur)="touched.set(true)" />
      <label [for]="id"><ng-content /></label>
    </div>
  `,
})
export class SpuntaComponent implements FormCheckboxControl {
  readonly checked = model(false);
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly touched = model(false);
  /** Al posto di `(change)` di mat-checkbox: `$event.checked`. */
  readonly cambio = output<SpuntaCambio>();

  protected readonly id = `spunta-${++progressivo}`;

  protected cambia(evento: Event): void {
    // il change nativo dell'input risale fino all'elemento: si ferma qui, il componente emette (cambio)
    evento.stopPropagation();
    const valore = (evento.target as HTMLInputElement).checked;
    this.checked.set(valore);
    this.cambio.emit({ checked: valore });
  }
}
