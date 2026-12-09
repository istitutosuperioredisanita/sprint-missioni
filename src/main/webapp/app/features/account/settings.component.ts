import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormField, FormRoot, email, form, maxLength, minLength, required } from '@angular/forms/signals';
import { HttpErrorResponse } from '@angular/common/http';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';

import { primoErrore } from '../../shared/form/errori';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { AccountService, DatiAccount, messaggioErrore } from './account.service';

/**
 * Dati dell'utente (rotta '#/settings'):
 * lettura e salvataggio su 'api/current-account', con messaggi di esito e validazione.
 */
@Component({
  selector: 'app-settings',
  imports: [MatIconModule, FormField, FormRoot, MatButtonModule, MatFormFieldModule, MatInputModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../../shared/elenco/sezione.scss', './account.scss'],
  template: `
    <section class="account mat-typography">
      <h2 class="account__titolo" [innerHTML]="'settings.title' | translate: { username: login() }"></h2>
      @if (success()) {
        <p class="account__esito account__esito--ok" role="status" data-testid="esito-ok" [innerHTML]="'settings.messages.success' | translate"></p>
      }
      @if (errorEmailExists()) {
        <p class="account__esito account__esito--ko" role="alert" data-testid="esito-email" [innerHTML]="'settings.messages.error.emailexists' | translate"></p>
      }
      @if (error()) {
        <p class="account__esito account__esito--ko" role="alert" data-testid="esito-ko" [innerHTML]="'settings.messages.error.fail' | translate"></p>
      }
      <section class="sezione sezione--anagrafica">
        <form class="account__form" [formRoot]="modulo">
          <div class="account__riga">
            <mat-form-field>
              <mat-label>{{ 'settings.form.firstname' | translate }}</mat-label>
              <input matInput [formField]="modulo.firstName" [placeholder]="'settings.form.firstname.placeholder' | translate" data-testid="firstName" />
              @switch (primoErrore(modulo.firstName)) {
                @case ('required') {
                  <mat-error>{{ 'settings.messages.validate.firstname.required' | translate }}</mat-error>
                }
                @case ('maxLength') {
                  <mat-error>{{ 'settings.messages.validate.firstname.maxlength' | translate }}</mat-error>
                }
              }
            </mat-form-field>
            <mat-form-field>
              <mat-label>{{ 'settings.form.lastname' | translate }}</mat-label>
              <input matInput [formField]="modulo.lastName" [placeholder]="'settings.form.lastname.placeholder' | translate" data-testid="lastName" />
              @switch (primoErrore(modulo.lastName)) {
                @case ('required') {
                  <mat-error>{{ 'settings.messages.validate.lastname.required' | translate }}</mat-error>
                }
                @case ('maxLength') {
                  <mat-error>{{ 'settings.messages.validate.lastname.maxlength' | translate }}</mat-error>
                }
              }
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
          <div class="account__azioni">
            <button mat-flat-button type="submit" [disabled]="modulo().invalid()" data-testid="salva">
              <mat-icon class="icona">save</mat-icon>{{ 'settings.form.button' | translate }}
            </button>
          </div>
        </form>
      </section>
    </section>
  `,
})
export class SettingsComponent implements OnInit {
  private readonly service = inject(AccountService);
  private readonly session = inject(SessioneAppService);

  readonly login = signal(this.session.account()?.login ?? '');
  readonly success = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly errorEmailExists = signal<string | null>(null);

  protected readonly primoErrore = primoErrore;
  private readonly valori = signal({ firstName: '', lastName: '', email: '' });
  /** Nome e cognome obbligatori (al massimo 50 caratteri); e-mail obbligatoria, valida, da 5 a 100 caratteri. */
  protected readonly modulo = form(
    this.valori,
    (campi) => {
      required(campi.firstName);
      maxLength(campi.firstName, 50);
      required(campi.lastName);
      maxLength(campi.lastName, 50);
      required(campi.email);
      email(campi.email);
      minLength(campi.email, 5);
      maxLength(campi.email, 100);
    },
    { submission: { action: async () => this.save() } },
  );

  /** Account letto dal server: al salvataggio si rimandano anche i campi non modificabili. */
  private settingsAccount: DatiAccount = {};

  ngOnInit(): void {
    this.carica();
  }

  save(): void {
    this.success.set(null);
    this.error.set(null);
    this.errorEmailExists.set(null);
    this.service.salva({ ...this.settingsAccount, ...this.valori() }).subscribe({
      next: () => {
        this.error.set(null);
        this.success.set('OK');
        this.carica();
      },
      error: (err: HttpErrorResponse) => {
        if (messaggioErrore(err, 'e-mail address already in use')) {
          this.errorEmailExists.set('ERROR');
        } else {
          this.error.set('ERROR');
        }
      },
    });
  }

  private carica(): void {
    this.session.setRootValue('salvataggio', true);
    this.service.leggi().subscribe({
      next: (a) => {
        this.settingsAccount = a ?? {};
        this.valori.set({ firstName: a?.firstName ?? '', lastName: a?.lastName ?? '', email: a?.email ?? '' });
        this.session.setRootValue('salvataggio', false);
      },
      error: () => this.session.setRootValue('salvataggio', false),
    });
  }
}
