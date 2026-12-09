import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, minLength, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';

import { primoErrore } from '../../shared/form/errori';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { AccountService } from './account.service';
import { PasswordStrengthComponent } from './password-strength.component';

/**
 * Cambio password (rotta '#/password'):
 * controllo che le due password coincidano e POST su 'app/rest/account/change_password'.
 */
@Component({
  selector: 'app-password',
  imports: [MatIconModule, FormField, FormRoot, MatButtonModule, MatFormFieldModule, MatInputModule, TranslatePipe, PasswordStrengthComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../../shared/elenco/sezione.scss', './account.scss'],
  template: `
    <section class="account mat-typography">
      <h2 class="account__titolo" [innerHTML]="'password.title' | translate: { username: login() }"></h2>
      @if (success()) {
        <p class="account__esito account__esito--ok" role="status" data-testid="esito-ok" [innerHTML]="'password.messages.success' | translate"></p>
      }
      @if (error()) {
        <p class="account__esito account__esito--ko" role="alert" data-testid="esito-ko" [innerHTML]="'password.messages.error' | translate"></p>
      }
      @if (doNotMatch()) {
        <p class="account__esito account__esito--ko" role="alert" data-testid="esito-diverse" [innerHTML]="'global.messages.error.dontmatch' | translate"></p>
      }
      <section class="sezione sezione--anagrafica">
        <form class="account__form" [formRoot]="modulo">
          <mat-form-field>
            <mat-label>{{ 'global.form.newpassword' | translate }}</mat-label>
            <mat-icon matIconPrefix class="icona">lock</mat-icon>
            <input matInput type="password" [formField]="modulo.password" autocomplete="new-password"
              [placeholder]="'global.form.newpassword.placeholder' | translate" data-testid="password" />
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
          <mat-form-field>
            <mat-label>{{ 'global.form.confirmpassword' | translate }}</mat-label>
            <mat-icon matIconPrefix class="icona">lock</mat-icon>
            <input matInput type="password" [formField]="modulo.confirmPassword" autocomplete="new-password"
              [placeholder]="'global.form.confirmpassword.placeholder' | translate" data-testid="confirmPassword" />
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
          <div class="account__azioni">
            <button mat-flat-button type="submit" [disabled]="modulo().invalid()" data-testid="salva">
              <mat-icon class="icona">save</mat-icon>{{ 'password.form.button' | translate }}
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
