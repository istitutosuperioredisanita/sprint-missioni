import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { AccountUtente } from '../../core/modelli/modelli';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { IconaComponent } from '../../shared/icona/icona.component';

/**
 * Pagina di errore (rotta '#/error'): accesso negato (403) o utente senza ruoli nell'applicazione.
 * Messaggio e account arrivano dallo stato globale, impostati
 * da AuthService prima di navigare qui.
 */
@Component({
  selector: 'app-error-page',
  imports: [IconaComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './error-page.component.html',
  styleUrl: './error-page.component.scss',
})
export class ErrorPageComponent {
  private readonly session = inject(SessioneAppService);

  readonly account = this.session.rootValue<AccountUtente>('account')?.login
    ? this.session.rootValue<AccountUtente>('account')
    : undefined;
  readonly authenticated = !!this.session.rootValue<boolean>('authenticated');
  readonly errorMessage = this.session.rootValue<string>('errorMessage');

  constructor() {
    // Il token viene cancellato:
    // per tornare nell'applicazione serve un nuovo accesso.
    this.session.removeToken();
  }
}
