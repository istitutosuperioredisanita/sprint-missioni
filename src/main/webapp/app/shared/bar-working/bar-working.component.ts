import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';

/**
 * Indicatore "Operazione in corso", mostrato mentre l'applicazione salva o carica dati.
 * Nella shell (app.component.ts):
 *   <app-bar-working [salvataggio]="salvataggio()" />
 */
@Component({
  selector: 'app-bar-working',
  imports: [MatProgressBarModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (salvataggio()) {
      <div class="bar-working" role="status" aria-live="polite">
        <span class="bar-working__label">{{ 'global.working' | translate }}</span>
        <mat-progress-bar mode="indeterminate" />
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
      background: var(--mat-sys-surface-container-high, #fff);
      color: var(--mat-sys-on-surface, #1a1c1e);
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
