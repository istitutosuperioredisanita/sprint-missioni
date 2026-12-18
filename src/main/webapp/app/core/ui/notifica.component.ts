import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { IconaComponent } from '../../shared/icona/icona.component';
import { NotificheService } from './notifiche.service';

/**
 * Notifica di esito positivo: la notification "success" di Bootstrap Italia (bianca, bordo e icona verdi) in basso,
 * con "Chiudi". Non blocca la pagina e si chiude da sola (NotificheService). Errori, avvisi e conferme restano
 * finestre. Il contenitore e' sempre nella pagina (aria-live), cosi' i lettori di schermo annunciano il testo.
 */
@Component({
  selector: 'app-notifica',
  imports: [IconaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="notifiche" aria-live="polite">
      @if (servizio.corrente(); as n) {
        <div class="notification with-icon success dismissable show notifica" data-testid="notifica" animate.enter="notifica--entra" animate.leave="notifica--esce">
          <h2 class="notifica__titolo"><app-icona class="notifica__icona" nome="check_circle" />Esito</h2>
          <p class="notifica__testo" data-testid="testo-notifica" [innerHTML]="n.testo"></p>
          <button type="button" class="btn notification-close notifica__chiudi" data-testid="chiudi-notifica" (click)="servizio.chiudi(n.id)">
            <app-icona nome="close" />
            <span class="visually-hidden">Chiudi</span>
          </button>
        </div>
      }
    </div>
  `,
})
export class NotificaComponent {
  protected readonly servizio = inject(NotificheService);
}
