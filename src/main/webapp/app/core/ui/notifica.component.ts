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
        <div class="notification with-icon success dismissable show notifica" data-testid="notifica">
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
  styles: `
    .notifica {
      display: block;
      z-index: 1100;
    }
    @media (min-width: 768px) {
      .notifica {
        left: 50%;
        right: auto;
        transform: translateX(-50%);
        width: min(560px, calc(100vw - 32px));
      }
    }
    /* icona affiancata al titolo (in Bootstrap Italia e' posizionata solo dentro un h5) */
    .notifica__titolo {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      font-size: 0.875rem;
      line-height: 1rem;
      font-weight: 700;
      text-transform: uppercase;
      color: #1a1c20;
    }
    .notifica__icona {
      flex: none;
      width: 24px;
      height: 24px;
      color: #008055;
    }
    .notifica__testo {
      margin: 4px 0 0 32px;
      color: #1a1c20;
    }
    .notifica__chiudi app-icona {
      width: 24px;
      height: 24px;
      color: #5d7083;
    }
    .notifica__chiudi:hover app-icona {
      color: #0066cc;
    }
  `,
})
export class NotificaComponent {
  protected readonly servizio = inject(NotificheService);
}
