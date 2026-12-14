import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { BarraAvanzamentoComponent } from '../caricamento/barra-avanzamento.component';

/**
 * Indicatore "Operazione in corso", mostrato mentre l'applicazione salva o carica dati.
 * Nella shell (app.component.ts):
 *   <app-bar-working [salvataggio]="salvataggio()" />
 */
@Component({
  selector: 'app-bar-working',
  imports: [BarraAvanzamentoComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (salvataggio()) {
      <div class="bar-working" role="status" aria-live="polite">
        <span class="bar-working__label">{{ 'global.working' | translate }}</span>
        <app-barra-avanzamento />
      </div>
    }
  `,
  styles: `
    .bar-working {
      position: fixed;
      left: 50%;
      bottom: 24px;
      transform: translateX(-50%);
      z-index: 2000;
      width: min(420px, calc(100vw - 32px));
      padding: 12px 16px 14px;
      border-radius: 8px;
      background: var(--mat-sys-surface-container-high, #e6e6e6);
      color: var(--mat-sys-on-surface, #1a1c20);
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
      display: grid;
      gap: 8px;
    }
    .bar-working__label {
      font: var(--mat-sys-body-medium, 14px/20px Roboto, sans-serif);
    }
  `,
})
export class BarWorkingComponent {
  /** true mentre e' in corso un'operazione (valore 'salvataggio' dello stato globale). */
  readonly salvataggio = input(false);
}
