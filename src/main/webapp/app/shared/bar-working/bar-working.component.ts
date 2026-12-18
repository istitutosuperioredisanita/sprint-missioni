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
      <div class="bar-working" [class.visually-hidden]="nascosta()" role="status" aria-live="polite">
        <span class="bar-working__label">{{ 'global.working' | translate }}</span>
        <app-barra-avanzamento />
      </div>
    }
  `,
})
export class BarWorkingComponent {
  /** true mentre e' in corso un'operazione (valore 'salvataggio' dello stato globale). */
  readonly salvataggio = input(false);
  /** L'operazione si vede gia' nel pulsante premuto: il riquadro resta solo per i lettori di schermo. */
  readonly nascosta = input(false);
}
