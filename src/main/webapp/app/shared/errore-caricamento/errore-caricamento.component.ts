import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { IconaComponent } from '../icona/icona.component';

/**
 * Dati che non si sono caricati: avviso dentro il riquadro, con "Riprova", invece di una finestra che blocca la
 * pagina. Si usa con httpResource: (riprova)="risorsa.reload()".
 *   @if (risorsa.error()) { <app-errore-caricamento [testo]="'faq.errore' | translate" (riprova)="risorsa.reload()" /> }
 */
@Component({
  selector: 'app-errore-caricamento',
  imports: [IconaComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="alert alert-danger errore" role="alert" data-testid="errore-caricamento" animate.enter="entra">
      <p class="errore__testo">{{ testo() || ('global.errore-caricamento' | translate) }}</p>
      <button class="btn btn-outline-primary btn-xs" type="button" data-testid="riprova" (click)="riprova.emit()">
        <app-icona nome="refresh" /> {{ 'global.riprova' | translate }}
      </button>
    </div>
  `,
})
export class ErroreCaricamentoComponent {
  /** Testo dell'avviso; senza, "Non è stato possibile caricare i dati." */
  readonly testo = input<string | null>(null);
  readonly riprova = output<void>();
}
