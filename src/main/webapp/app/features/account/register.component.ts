import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, email, form, maxLength, minLength, pattern, required } from '@angular/forms/signals';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { primoErrore } from '../../shared/form/errori';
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
  styleUrls: ['../../shared/elenco/sezione.scss', './account.scss'],
  template: `
    <section class="account">
      <h2 class="account__titolo">{{ 'register.title' | translate }}</h2>
      @if (success()) {
        <p class="account__esito account__esito--ok" role="status" data-testid="esito-ok">{{ 'register.messages.success' | translate }}</p>
      }
      @if (error()) {
        <p class="account__esito account__esito--ko" role="alert" data-testid="esito-ko">{{ 'register.messages.error.fail' | translate }}</p>
      }
      @if (errorUserExists()) {
        <p class="account__esito account__esito--ko" role="alert" data-testid="esito-login">{{ 'register.messages.error.userexists' | translate }}</p>
      }
      @if (errorEmailExists()) {
        <p class="account__esito account__esito--ko" role="alert" data-testid="esito-email">{{ 'register.messages.error.emailexists' | translate }}</p>
      }
      @if (doNotMatch()) {
        <p class="account__esito account__esito--ko" role="alert" data-testid="esito-diverse">{{ 'global.messages.error.dontmatch' | translate }}</p>
      }
      @if (!success()) {
        <section class="sezione sezione--anagrafica">
          <form class="account__form" [formRoot]="modulo">
            <app-campo [etichetta]="'global.form.username' | translate" [campo]="modulo.login">
              <app-icona campoPrima class="icona" nome="person" />
              <input appCampo [formField]="modulo.login" autocomplete="off" [placeholder]="'global.form.username.placeholder' | translate" data-testid="login" />
              @switch (primoErrore(modulo.login)) {
                @case ('required') {
                  <span campoErrore>{{ 'register.messages.validate.login.required' | translate }}</span>
                }
                @case ('pattern') {
                  <span campoErrore>{{ 'register.messages.validate.login.pattern' | translate }}</span>
                }
                @case ('maxLength') {
                  <span campoErrore>{{ 'register.messages.validate.login.maxlength' | translate }}</span>
                }
              }
            </app-campo>
            <div class="account__riga">
              <app-campo [etichetta]="'global.form.firstName' | translate" [campo]="modulo.firstName">
                <input appCampo [formField]="modulo.firstName" [placeholder]="'global.form.firstName.placeholder' | translate" data-testid="firstName" />
                <span campoErrore>{{ 'register.messages.validate.firstName.required' | translate }}</span>
              </app-campo>
              <app-campo [etichetta]="'global.form.lastName' | translate" [campo]="modulo.lastName">
                <input appCampo [formField]="modulo.lastName" [placeholder]="'global.form.lastName.placeholder' | translate" data-testid="lastName" />
                <span campoErrore>{{ 'register.messages.validate.lastName.required' | translate }}</span>
              </app-campo>
            </div>
            <app-campo [etichetta]="'global.form.email' | translate" [campo]="modulo.email">
              <app-icona campoPrima class="icona" nome="mail" />
              <input appCampo type="email" [formField]="modulo.email" [placeholder]="'global.form.email.placeholder' | translate" data-testid="email" />
              @switch (primoErrore(modulo.email)) {
                @case ('required') {
                  <span campoErrore>{{ 'global.messages.validate.email.required' | translate }}</span>
                }
                @case ('email') {
                  <span campoErrore>{{ 'global.messages.validate.email.invalid' | translate }}</span>
                }
                @case ('minLength') {
                  <span campoErrore>{{ 'global.messages.validate.email.minlength' | translate }}</span>
                }
                @case ('maxLength') {
                  <span campoErrore>{{ 'global.messages.validate.email.maxlength' | translate }}</span>
                }
              }
            </app-campo>
            <div class="account__riga">
              <div>
                <app-campo [etichetta]="'global.form.newpassword' | translate" [campo]="modulo.password">
                  <input appCampo type="password" [formField]="modulo.password" autocomplete="new-password" [placeholder]="'global.form.newpassword.placeholder' | translate" data-testid="password" />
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
              </div>
              <app-campo [etichetta]="'global.form.confirmpassword' | translate" [campo]="modulo.confirmPassword">
                <input appCampo type="password" [formField]="modulo.confirmPassword" autocomplete="new-password" [placeholder]="'global.form.confirmpassword.placeholder' | translate" data-testid="confirmPassword" />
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
            </div>
            <div class="account__azioni">
              <button class="btn btn-primary btn-xs" type="submit" [disabled]="modulo().invalid()" data-testid="registra">
                <app-icona class="icona" nome="add_circle" />{{ 'register.form.button' | translate }}
              </button>
            </div>
          </form>
        </section>
        <p class="account__esito account__esito--info">
          {{ 'global.messages.info.authenticated' | translate }} <a routerLink="/login">{{ 'global.menu.account.login' | translate }}</a>
        </p>
      }
    </section>
  `,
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
