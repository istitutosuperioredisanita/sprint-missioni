import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, pattern, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslatePipe } from '@ngx-translate/core';

import { fromServerDate, itDateProviders, toServerDate } from '../../core/date/it-date-adapter';
import { isApplicationError } from '../../core/http/app-error.interceptor';
import { AccountUtente } from '../../core/modelli/modelli';
import { UiService } from '../../core/ui/ui.service';
import { primoErrore } from '../../shared/form/errori';
import { UtenteLavoroComponent } from '../../shared/utente-lavoro/utente-lavoro.component';
import { AnagraficheService, NUMERO_PATENTE_REGEX } from './anagrafiche.service';

interface ValoriPatente {
  numero: string;
  dataRilascio: Date | null;
  dataScadenza: Date | null;
  ente: string;
}
const VUOTI: ValoriPatente = { numero: '', dataRilascio: null, dataScadenza: null, ente: '' };

/**
 * Dati della patente del dipendente (rotta '#/datiPatente').
 */
@Component({
  selector: 'app-dati-patente',
  imports: [
    FormField,
    FormRoot,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    TranslatePipe,
    UtenteLavoroComponent,
  ],
  providers: [itDateProviders],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dati-patente.component.html',
  styleUrl: './anagrafiche.scss',
})
export class DatiPatenteComponent {
  private readonly service = inject(AnagraficheService);
  private readonly ui = inject(UiService);

  readonly utente = signal<AccountUtente | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly id = signal<number | null>(null);

  protected readonly primoErrore = primoErrore;
  private readonly valori = signal<ValoriPatente>(VUOTI);
  /** Numero: obbligatorio, nel formato delle patenti italiane, al massimo 50 caratteri. Date ed ente obbligatori. */
  protected readonly modulo = form(
    this.valori,
    (campi) => {
      required(campi.numero);
      pattern(campi.numero, NUMERO_PATENTE_REGEX);
      maxLength(campi.numero, 50);
      required(campi.dataRilascio);
      required(campi.dataScadenza);
      required(campi.ente);
      maxLength(campi.ente, 100);
    },
    { submission: { action: async () => this.save() } },
  );

  selectUtente(account: AccountUtente | null): void {
    this.utente.set(account);
    this.reset();
    if (!account) return;
    this.loading.set(true);
    this.service.getDatiPatente(account.login).subscribe({
      next: (d) => {
        this.loading.set(false);
        this.id.set(d?.id ?? null);
        this.modulo().reset({
          numero: d?.numero ?? '',
          dataRilascio: fromServerDate(d?.dataRilascio),
          dataScadenza: fromServerDate(d?.dataScadenza),
          ente: d?.ente ?? '',
        });
      },
      error: () => this.loading.set(false),
    });
  }

  save(): void {
    const account = this.utente();
    if (this.saving() || !account) return;
    const v = this.valori();
    this.saving.set(true);
    this.service
      .saveDatiPatente({
        id: this.id() ?? undefined,
        numero: v.numero?.trim().toUpperCase(),
        ente: v.ente?.trim(),
        dataRilascio: toServerDate(v.dataRilascio),
        dataScadenza: toServerDate(v.dataScadenza),
        uid: account.login,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.ui.ok_message('Dati patente salvati.');
          // l'id serve per le modifiche e l'eliminazione successive
          this.service.getDatiPatente(account.login).subscribe((d) => this.id.set(d?.id ?? null));
        },
        error: (err) => {
          this.saving.set(false);
          if (!isApplicationError(err)) this.ui.error('Errore: i dati della patente non sono stati salvati.');
        },
      });
  }

  confirmDelete(): void {
    const id = this.id();
    if (!id) return;
    this.ui.confirmCRUD("Confermi l'eliminazione dei dati della patente?", () =>
      this.service.deleteDatiPatente(id).subscribe({
        next: () => {
          this.reset();
          this.ui.ok_message('Dati patente eliminati.');
        },
        error: (err) => {
          if (!isApplicationError(err)) this.ui.error('Errore: i dati della patente non sono stati eliminati.');
        },
      }),
    );
  }

  private reset(): void {
    this.id.set(null);
    this.modulo().reset(VUOTI);
  }
}
