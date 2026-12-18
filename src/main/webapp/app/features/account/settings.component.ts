import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormField, FormRoot, email, form, maxLength, minLength, required } from '@angular/forms/signals';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslatePipe } from '@ngx-translate/core';

import { primoErrore } from '../../shared/form/campi';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { AccountService, DatiAccount, messaggioErrore } from './account.service';
import { IconaComponent } from '../../shared/icona/icona.component';
import { CAMPI } from '../../shared/campo';
import { TracciaModificheDirective } from '../../shared/form/traccia-modifiche.directive';
import { ModificheService } from '../../core/routing/modifiche-non-salvate';

/**
 * Dati dell'utente (rotta '#/settings'):
 * lettura e salvataggio su 'api/current-account', con messaggi di esito e validazione.
 */
@Component({
  selector: 'app-settings',
  imports: [IconaComponent, FormField, FormRoot, ...CAMPI, TracciaModificheDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './account.scss',
  templateUrl: './settings.component.html',
})
export class SettingsComponent implements OnInit {
  private readonly service = inject(AccountService);
  private readonly session = inject(SessioneAppService);
  private readonly modifiche = inject(ModificheService);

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
        this.modifiche.salvate();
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
