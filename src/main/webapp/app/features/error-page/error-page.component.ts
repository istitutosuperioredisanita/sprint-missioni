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
  template: `
    <section class="error-page mat-typography">
      @if (account; as a) {
        <div class="error-page__card">
          <div class="error-page__corpo">
            <h2 class="error-page__titolo">
              <app-icona class="text-warning" nome="warning" />
              Sistema non disponibile per l'utente {{ a.login }}
            </h2>
            <p class="error-page__lead">
              Ciao {{ a.firstName }}, siamo spiacenti ma la tua utenza <strong>{{ a.login }}</strong> non ha accesso a questo sistema.
            </p>
            <dl class="error-page__dati">
              <dt>login</dt><dd>{{ a.login }}</dd>
              <dt>nome</dt><dd>{{ a.firstName }}</dd>
              <dt>cognome</dt><dd>{{ a.lastName }}</dd>
              <dt>email</dt><dd>{{ a.email }}</dd>
            </dl>
          </div>
        </div>
      } @else {
        <h1>{{ 'errors.title' | translate }}</h1>
        @if (authenticated && errorMessage) {
          <p class="error-page__message">{{ errorMessage | translate }}</p>
        }
      }
    </section>
  `,
  styles: `
    .error-page {
      max-width: 760px;
      margin: 0 auto;
      padding-top: 16px;
    }
    /* scheda come le card di Bootstrap Italia: bianca, bordo chiaro, angoli 4px, ombra leggera */
    .error-page__card {
      background: #fff;
      border: 1px solid #d9dadb;
      border-radius: 4px;
      box-shadow: 0 2px 20px rgb(0 0 0 / 10%);
    }
    .error-page__corpo {
      padding: 24px;
    }
    .error-page__titolo {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 24px;
      line-height: 32px;
      font-weight: 700;
      color: #1a1c20;
      margin: 0 0 16px;
    }
    .error-page__lead {
      font-size: 18px;
      margin: 8px 0 16px;
    }
    .error-page__dati {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 4px 12px;
      font-family: monospace;
    }
    .error-page__dati dt {
      font-weight: normal;
    }
    .error-page__dati dd {
      margin: 0;
      font-weight: bold;
    }
    .error-page__message {
      padding: 12px 16px;
      border-radius: 4px;
      background: #e6f5ee;
      color: #00573a;
    }
  `,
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
