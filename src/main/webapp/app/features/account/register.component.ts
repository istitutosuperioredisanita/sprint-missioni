import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, email, form, maxLength, minLength, pattern, required } from '@angular/forms/signals';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { primoErrore } from '../../shared/form/campi';
import { AccountService, messaggioErrore } from './account.service';
import { PasswordStrengthComponent } from './password-strength.component';
import { IconaComponent } from '../../shared/icona/icona.component';
import { CAMPI } from '../../shared/campo';

/**
 * Registrazione di un nuovo utente (rotta '#/register'):
 * controllo delle password, lingua corrente in langKey, POST su 'api/register' e messaggi per login o e-mail gia' usati.
 */
@Component({
  selector: 'app-register',
  imports: [IconaComponent, FormField, FormRoot, ...CAMPI, TranslatePipe, PasswordStrengthComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './account.scss',
  templateUrl: './register.component.html',
})
export class RegisterComponent {
  private readonly service = inject(AccountService);
  private readonly translate = inject(TranslateService);

  readonly success = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly doNotMatch = signal<string | null>(null);
  readonly errorUserExists = signal<string | null>(null);
  readonly errorEmailExists = signal<string | null>(null);

  protected readonly primoErrore = primoErrore;
  private readonly valori = signal({ login: '', firstName: '', lastName: '', email: '', password: '', confirmPassword: '' });
  /**
   * Utente: minuscole e cifre, fino a 50 caratteri. Nome e cognome: obbligatori, al massimo 50. E-mail: valida, da 5 a 100.
   * Password e conferma: da 4 a 50 caratteri.
   */
  protected readonly modulo = form(
    this.valori,
    (campi) => {
      required(campi.login);
      pattern(campi.login, /^[a-z0-9]*$/);
      maxLength(campi.login, 50);
      for (const campo of [campi.firstName, campi.lastName]) {
        required(campo);
        maxLength(campo, 50);
      }
      required(campi.email);
      email(campi.email);
      minLength(campi.email, 5);
      maxLength(campi.email, 100);
      for (const campo of [campi.password, campi.confirmPassword]) {
        required(campo);
        minLength(campo, 4);
        maxLength(campo, 50);
      }
    },
    { submission: { action: async () => this.register() } },
  );

  register(): void {
    const { confirmPassword, ...registerAccount } = this.valori();
    if (registerAccount.password !== confirmPassword) {
      this.doNotMatch.set('ERROR');
      return;
    }
    this.doNotMatch.set(null);
    this.success.set(null);
    this.error.set(null);
    this.errorUserExists.set(null);
    this.errorEmailExists.set(null);
    this.service.registra({ ...registerAccount, langKey: this.translate.getCurrentLang() }).subscribe({
      next: () => this.success.set('OK'),
      error: (err: HttpErrorResponse) => {
        if (messaggioErrore(err, 'login already in use')) {
          this.error.set(null);
          this.errorUserExists.set('ERROR');
        } else if (messaggioErrore(err, 'e-mail address already in use')) {
          this.error.set(null);
          this.errorEmailExists.set('ERROR');
        } else {
          this.error.set('ERROR');
        }
      },
    });
  }
}
