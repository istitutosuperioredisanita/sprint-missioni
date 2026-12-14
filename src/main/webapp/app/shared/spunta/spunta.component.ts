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
  styles: `
    :host {
      display: inline-block;
      vertical-align: middle;
    }
    .form-check {
      margin: 0;
      padding: 6px 0;
    }
    /* l'input nativo (trasparente) sta sopra la casella disegnata da Bootstrap Italia, cosi' riceve direttamente clic e tocchi */
    .form-check [type='checkbox'] {
      left: 0;
      top: 4px;
      width: 28px;
      height: 28px;
      z-index: 2;
      cursor: pointer;
    }
    .form-check [type='checkbox'] + label {
      font-size: 1rem;
      font-weight: 600;
      line-height: 24px;
      color: var(--bs-body-color, #1a1c20);
    }
    /* l'anello di fuoco di Bootstrap Italia solo da tastiera, come negli altri controlli (_compatibilita.scss) */
    .form-check [type='checkbox']:focus:not(:focus-visible) + label {
      border-color: inherit !important;
      box-shadow: none !important;
      outline: none !important;
    }
    .form-check [type='checkbox']:disabled + label {
      cursor: default;
    }
    /*
     * Caselle ben riconoscibili: bordo grigio-blu scuro (#5D7083, contrasto 5:1) quando non scelte, blu pieno con la
     * spunta bianca quando scelte. Anche bloccate (sola lettura) quella scelta resta piena, in grigio scuro, e le altre
     * hanno bordo e testo attenuati: si vede subito qual e' la voce scelta.
     */
    .form-check [type='checkbox']:not(:checked) + label::after {
      border-color: #5d7083;
      background-color: #fff;
    }
    .form-check [type='checkbox']:checked + label::after {
      border-color: #0066cc;
      background-color: #0066cc;
    }
    .form-check [type='checkbox']:checked + label::before {
      opacity: 1;
    }
    .form-check [type='checkbox']:disabled:checked + label::after {
      border-color: #5d7083;
      background-color: #5d7083;
    }
    .form-check [type='checkbox']:disabled:not(:checked) + label::after {
      border-color: #c5c7c9;
      background-color: #f5f5f5;
    }
    .form-check [type='checkbox']:disabled:not(:checked) + label {
      color: #5d7083;
      font-weight: 400;
    }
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
