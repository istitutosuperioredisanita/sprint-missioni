import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, minLength, required } from '@angular/forms/signals';
import { TranslatePipe } from '@ngx-translate/core';

import { primoErrore } from '../../shared/form/campi';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { AccountService } from './account.service';
import { PasswordStrengthComponent } from './password-strength.component';
import { IconaComponent } from '../../shared/icona/icona.component';
import { CAMPI } from '../../shared/campo';
import { TracciaModificheDirective } from '../../shared/form/traccia-modifiche.directive';
import { ModificheService } from '../../core/routing/modifiche-non-salvate';

/**
 * Cambio password (rotta '#/password'):
 * controllo che le due password coincidano e POST su 'app/rest/account/change_password'.
 */
@Component({
  selector: 'app-password',
  imports: [IconaComponent, FormField, FormRoot, ...CAMPI, TracciaModificheDirective, TranslatePipe, PasswordStrengthComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './account.scss',
  templateUrl: './password.component.html',
})
export class PasswordComponent {
  private readonly service = inject(AccountService);
  private readonly session = inject(SessioneAppService);
  private readonly modifiche = inject(ModificheService);

  readonly login = signal(this.session.account()?.login ?? '');
  readonly success = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly doNotMatch = signal<string | null>(null);

  protected readonly primoErrore = primoErrore;
  private readonly valori = signal({ password: '', confirmPassword: '' });
  /** Le due password: obbligatorie, da 5 a 50 caratteri. */
  protected readonly modulo = form(
    this.valori,
    (campi) => {
      for (const campo of [campi.password, campi.confirmPassword]) {
        required(campo);
        minLength(campo, 5);
        maxLength(campo, 50);
      }
    },
    { submission: { action: async () => this.changePassword() } },
  );

  changePassword(): void {
    const { password, confirmPassword } = this.valori();
    if (password !== confirmPassword) {
      this.doNotMatch.set('ERROR');
      return;
    }
    this.doNotMatch.set(null);
    this.service.cambiaPassword(password).subscribe({
      next: () => {
        this.modifiche.salvate();
        this.error.set(null);
        this.success.set('OK');
      },
      error: () => {
        this.success.set(null);
        this.error.set('ERROR');
      },
    });
  }
}
