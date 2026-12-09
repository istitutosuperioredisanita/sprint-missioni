import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';

import { AuthService } from '../../core/auth/auth.service';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';

/**
 * Pagina di accesso (rotta /login):
 * - legge il profilo (api/profile/info): con Keycloak attivo la form resta nascosta (isUserKeycloak),
 *   altrimenti si mostra (isUserNotKeycloak); i due flag sono nello stato globale perche' li usa il menu;
 * - se l'utente e' gia' autenticato (api/current-account con uid) entra senza credenziali;
 * - "Accedi" passa utente e password ad AuthService.login;
 * - l'errore di autenticazione e' il valore 'authenticationError', impostato da AuthService.
 */
@Component({
  selector: 'app-login',
  imports: [MatIconModule, FormField, FormRoot, MatButtonModule, MatFormFieldModule, MatInputModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly session = inject(SessioneAppService);
  private readonly destroyRef = inject(DestroyRef);

  /** True se il login e' con utente e password (nessun Keycloak). */
  readonly locale = signal(false);
  readonly errore = signal(false);
  /** Credenziali: entrambe obbligatorie. "Accedi" resta disabilitato finche' il modulo non e' valido. */
  private readonly credenziali = signal({ username: '', password: '' });
  protected readonly modulo = form(
    this.credenziali,
    (campi) => {
      required(campi.username);
      required(campi.password);
    },
    { submission: { action: async () => this.accedi() } },
  );
  readonly completo = computed(() => this.modulo().valid());

  ngOnInit(): void {
    this.session.setRootValue('salvataggio', true);
    this.session.setRootValue('isUserNotKeycloak', false);
    this.session.setRootValue('isUserKeycloak', false);

    const smetti = this.session.watch<boolean>('authenticationError', (valore) => this.errore.set(!!valore));
    this.destroyRef.onDestroy(smetti);

    this.run(this.auth.profileInfo(), (profilo) => {
      if (profilo.keycloakEnabled) {
        this.session.setRootValue('isUserKeycloak', true);
      } else {
        this.session.setRootValue('isUserNotKeycloak', true);
        this.locale.set(true);
      }
      this.run(this.auth.currentAccount(), (account) => {
        this.session.setRootValue('salvataggio', false);
        if (account && account.uid) {
          this.auth.login({ user: account });
        }
      });
    });
  }

  accedi(): void {
    if (!this.completo()) {
      return;
    }
    const { username, password } = this.credenziali();
    this.auth.login({ username, password });
  }

  /** Le callback delle promesse rientrano nella zona di Angular. */
  private run<T>(promise: PromiseLike<T>, done: (value: T) => void): void {
    promise.then((value) => done(value));
  }
}
