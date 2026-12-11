import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, email, form, maxLength, minLength, pattern, required } from '@angular/forms/signals';
import { HttpErrorResponse } from '@angular/common/http';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { primoErrore } from '../../shared/form/errori';
import { AccountService, messaggioErrore } from './account.service';
import { PasswordStrengthComponent } from './password-strength.component';

/**
 * Registrazione di un nuovo utente (rotta '#/register'):
 * controllo delle password, lingua corrente in langKey, POST su 'api/register' e messaggi per login o e-mail gia' usati.
 */
@Component({
  selector: 'app-register',
  imports: [MatIconModule, FormField, FormRoot, MatButtonModule, MatFormFieldModule, MatInputModule, TranslatePipe, PasswordStrengthComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../../shared/elenco/sezione.scss', './account.scss'],
  template: `
    <section class="account mat-typography">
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
            <mat-form-field>
              <mat-label>{{ 'global.form.username' | translate }}</mat-label>
              <mat-icon matIconPrefix class="icona">person</mat-icon>
              <input matInput [formField]="modulo.login" autocomplete="off" [placeholder]="'global.form.username.placeholder' | translate" data-testid="login" />
              @switch (primoErrore(modulo.login)) {
                @case ('required') {
                  <mat-error>{{ 'register.messages.validate.login.required' | translate }}</mat-error>
                }
                @case ('pattern') {
                  <mat-error>{{ 'register.messages.validate.login.pattern' | translate }}</mat-error>
                }
                @case ('maxLength') {
                  <mat-error>{{ 'register.messages.validate.login.maxlength' | translate }}</mat-error>
                }
              }
            </mat-form-field>
            <div class="account__riga">
              <mat-form-field>
                <mat-label>{{ 'global.form.firstName' | translate }}</mat-label>
                <input matInput [formField]="modulo.firstName" [placeholder]="'global.form.firstName.placeholder' | translate" data-testid="firstName" />
                <mat-error>{{ 'register.messages.validate.firstName.required' | translate }}</mat-error>
              </mat-form-field>
              <mat-form-field>
                <mat-label>{{ 'global.form.lastName' | translate }}</mat-label>
                <input matInput [formField]="modulo.lastName" [placeholder]="'global.form.lastName.placeholder' | translate" data-testid="lastName" />
                <mat-error>{{ 'register.messages.validate.lastName.required' | translate }}</mat-error>
              </mat-form-field>
            </div>
            <mat-form-field>
              <mat-label>{{ 'global.form.email' | translate }}</mat-label>
              <mat-icon matIconPrefix class="icona">mail</mat-icon>
              <input matInput type="email" [formField]="modulo.email" [placeholder]="'global.form.email.placeholder' | translate" data-testid="email" />
              @switch (primoErrore(modulo.email)) {
                @case ('required') {
                  <mat-error>{{ 'global.messages.validate.email.required' | translate }}</mat-error>
                }
                @case ('email') {
                  <mat-error>{{ 'global.messages.validate.email.invalid' | translate }}</mat-error>
                }
                @case ('minLength') {
                  <mat-error>{{ 'global.messages.validate.email.minlength' | translate }}</mat-error>
                }
                @case ('maxLength') {
                  <mat-error>{{ 'global.messages.validate.email.maxlength' | translate }}</mat-error>
                }
              }
            </mat-form-field>
            <div class="account__riga">
              <div>
                <mat-form-field>
                  <mat-label>{{ 'global.form.newpassword' | translate }}</mat-label>
                  <input matInput type="password" [formField]="modulo.password" autocomplete="new-password" [placeholder]="'global.form.newpassword.placeholder' | translate" data-testid="password" />
                  @switch (primoErrore(modulo.password)) {
                    @case ('required') {
                      <mat-error>{{ 'global.messages.validate.newpassword.required' | translate }}</mat-error>
                    }
                    @case ('minLength') {
                      <mat-error>{{ 'global.messages.validate.newpassword.minlength' | translate }}</mat-error>
                    }
                    @case ('maxLength') {
                      <mat-error>{{ 'global.messages.validate.newpassword.maxlength' | translate }}</mat-error>
                    }
                  }
                </mat-form-field>
                <app-password-strength [password]="modulo.password().value()" />
              </div>
              <mat-form-field>
                <mat-label>{{ 'global.form.confirmpassword' | translate }}</mat-label>
                <input matInput type="password" [formField]="modulo.confirmPassword" autocomplete="new-password" [placeholder]="'global.form.confirmpassword.placeholder' | translate" data-testid="confirmPassword" />
                @switch (primoErrore(modulo.confirmPassword)) {
                  @case ('required') {
                    <mat-error>{{ 'global.messages.validate.confirmpassword.required' | translate }}</mat-error>
                  }
                  @case ('minLength') {
                    <mat-error>{{ 'global.messages.validate.confirmpassword.minlength' | translate }}</mat-error>
                  }
                  @case ('maxLength') {
                    <mat-error>{{ 'global.messages.validate.confirmpassword.maxlength' | translate }}</mat-error>
                  }
                }
              </mat-form-field>
            </div>
            <div class="account__azioni">
              <button mat-flat-button type="submit" [disabled]="modulo().invalid()" data-testid="registra">
                <mat-icon class="icona">add_circle</mat-icon>{{ 'register.form.button' | translate }}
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
