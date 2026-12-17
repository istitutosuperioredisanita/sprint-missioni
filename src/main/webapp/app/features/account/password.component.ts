import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, minLength, required } from '@angular/forms/signals';
import { TranslatePipe } from '@ngx-translate/core';

import { primoErrore } from '../../shared/form/errori';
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
  styleUrls: ['../../shared/elenco/sezione.scss', './account.scss'],
  template: `
    <section class="account" appTracciaModifiche>
      <h2 class="account__titolo">{{ 'password.title' | translate: { username: login() } }}</h2>
      @if (success()) {
        <p class="account__esito account__esito--ok" role="status" data-testid="esito-ok">{{ 'password.messages.success' | translate }}</p>
      }
      @if (error()) {
        <p class="account__esito account__esito--ko" role="alert" data-testid="esito-ko">{{ 'password.messages.error' | translate }}</p>
      }
      @if (doNotMatch()) {
        <p class="account__esito account__esito--ko" role="alert" data-testid="esito-diverse">{{ 'global.messages.error.dontmatch' | translate }}</p>
      }
      <section class="sezione sezione--anagrafica">
        <form class="account__form" [formRoot]="modulo">
          <app-campo [etichetta]="'global.form.newpassword' | translate" [campo]="modulo.password">
            <app-icona campoPrima class="icona" nome="lock" />
            <input appCampo type="password" [formField]="modulo.password" autocomplete="new-password"
              [placeholder]="'global.form.newpassword.placeholder' | translate" data-testid="password" />
            @switch (primoErrore(modulo.password)) {
              @case ('required') {
                <span campoErrore>{{ 'global.messages.validate.newpassword.required' | translate }}</span>
              }
              @case ('minLength') {
                <span campoErrore>{{ 'global.messages.validate.newpassword.minlength' | translate }}</span>
              }
              @case ('maxLength') {
                <span campoErrore>{{ 'global.messages.validate.newpassword.maxlength' | translate }}</span>
              }
            }
          </app-campo>
          <app-password-strength [password]="modulo.password().value()" />
          <app-campo [etichetta]="'global.form.confirmpassword' | translate" [campo]="modulo.confirmPassword">
            <app-icona campoPrima class="icona" nome="lock" />
            <input appCampo type="password" [formField]="modulo.confirmPassword" autocomplete="new-password"
              [placeholder]="'global.form.confirmpassword.placeholder' | translate" data-testid="confirmPassword" />
            @switch (primoErrore(modulo.confirmPassword)) {
              @case ('required') {
                <span campoErrore>{{ 'global.messages.validate.confirmpassword.required' | translate }}</span>
              }
              @case ('minLength') {
                <span campoErrore>{{ 'global.messages.validate.confirmpassword.minlength' | translate }}</span>
              }
              @case ('maxLength') {
                <span campoErrore>{{ 'global.messages.validate.confirmpassword.maxlength' | translate }}</span>
              }
            }
          </app-campo>
          <div class="account__azioni">
            <button class="btn btn-primary btn-xs" type="submit" [disabled]="modulo().invalid()" data-testid="salva">
              <app-icona class="icona" nome="save" />{{ 'password.form.button' | translate }}
            </button>
          </div>
        </form>
      </section>
    </section>
  `,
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
