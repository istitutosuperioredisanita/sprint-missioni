import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

import { itDateProviders } from '../../core/date/it-date-adapter';

type Estremo = 'inizio' | 'fine';

const due = (n: number) => String(n).padStart(2, '0');

/** Valore dell'input come Date (null se vuoto o non valido). */
function comeData(valore: Date | string | null | undefined): Date | null {
  if (valore === null || valore === undefined || valore === '') return null;
  const data = valore instanceof Date ? valore : new Date(valore);
  return isNaN(data.getTime()) ? null : data;
}

/**
 * Data e ora di inizio e fine.
 * La fine non puo' precedere l'inizio: una scelta che lo violerebbe viene rifiutata.
 */
@Component({
  selector: 'app-intervallo-date-ora',
  imports: [MatDatepickerModule, MatFormFieldModule, MatInputModule],
  providers: itDateProviders,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (r of [ripristino()]; track r) {
      <div class="intervallo">
        <div class="intervallo__estremo">
          <mat-form-field subscriptSizing="dynamic" class="intervallo__data">
            <mat-label>{{ etichettaInizio() }}</mat-label>
            <input matInput [matDatepicker]="pi" data-testid="data-inizio" [value]="inizio()" [max]="fine()" [disabled]="disabilitato()"
                   (dateChange)="cambiaData('inizio', $event.value)" />
            <mat-datepicker-toggle matIconSuffix [for]="pi" [disabled]="disabilitato()" />
            <mat-datepicker #pi />
          </mat-form-field>
          <mat-form-field subscriptSizing="dynamic" class="intervallo__ora">
            <mat-label>Ora</mat-label>
            <input matInput type="text" inputmode="numeric" maxlength="5" placeholder="hh:mm" class="intervallo__testo-ora" data-testid="ora-inizio" [value]="ora(inizio())" [disabled]="disabilitato() || !inizio()"
                   #oraInizio (change)="cambiaOra('inizio', oraInizio.value)" />
          </mat-form-field>
        </div>
        <div class="intervallo__estremo">
          <mat-form-field subscriptSizing="dynamic" class="intervallo__data">
            <mat-label>{{ etichettaFine() }}</mat-label>
            <input matInput [matDatepicker]="pf" data-testid="data-fine" [value]="fine()" [min]="inizio()" [disabled]="disabilitato()"
                   (dateChange)="cambiaData('fine', $event.value)" />
            <mat-datepicker-toggle matIconSuffix [for]="pf" [disabled]="disabilitato()" />
            <mat-datepicker #pf />
          </mat-form-field>
          <mat-form-field subscriptSizing="dynamic" class="intervallo__ora">
            <mat-label>Ora</mat-label>
            <input matInput type="text" inputmode="numeric" maxlength="5" placeholder="hh:mm" class="intervallo__testo-ora" data-testid="ora-fine" [value]="ora(fine())" [disabled]="disabilitato() || !fine()"
                   #oraFine (change)="cambiaOra('fine', oraFine.value)" />
          </mat-form-field>
        </div>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .intervallo {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 12px 16px;
    }
    .intervallo__estremo {
      display: flex;
      gap: 8px;
    }
    .intervallo__data {
      flex: 1 1 auto;
    }
    .intervallo__ora {
      flex: 0 0 100px;
    }
    .intervallo__testo-ora {
      font-variant-numeric: tabular-nums;
      text-align: center;
    }
  `,
})
export class IntervalloDateOraComponent {
  /** Data e ora di inizio: anche come testo ISO, come arriva dal server. */
  readonly inizio = input<Date | null, Date | string | null | undefined>(null, { transform: comeData });
  readonly fine = input<Date | null, Date | string | null | undefined>(null, { transform: comeData });
  readonly etichettaInizio = input('');
  readonly etichettaFine = input('');
  readonly disabilitato = input(false);

  readonly inizioChange = output<Date>();
  readonly fineChange = output<Date>();
  /** Dopo ogni modifica accettata. */
  readonly cambiato = output<void>();

  /** Cambia a ogni rifiuto: ricrea i campi, che tornano al valore valido. */
  protected readonly ripristino = signal(0);

  protected ora(d: Date | null): string {
    return d ? `${due(d.getHours())}:${due(d.getMinutes())}` : '';
  }

  protected cambiaData(estremo: Estremo, data: Date | null): void {
    if (!data) return;
    const attuale = estremo === 'inizio' ? this.inizio() : this.fine();
    const nuova = new Date(data.getFullYear(), data.getMonth(), data.getDate(), attuale?.getHours() ?? 0, attuale?.getMinutes() ?? 0);
    this.applica(estremo, nuova);
  }

  protected cambiaOra(estremo: Estremo, testo: string): void {
    const attuale = estremo === 'inizio' ? this.inizio() : this.fine();
    // ora nel formato 24 ore (DD/MM/YYYY HH:mm): 8:30, 08:30 o 08.30
    const m = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(testo);
    if (!attuale || !m || Number(m[1]) > 23 || Number(m[2]) > 59) {
      this.ripristino.update((n) => n + 1);
      return;
    }
    this.applica(estremo, new Date(attuale.getFullYear(), attuale.getMonth(), attuale.getDate(), Number(m[1]), Number(m[2])));
  }

  private applica(estremo: Estremo, nuova: Date): void {
    const inizio = estremo === 'inizio' ? nuova : this.inizio();
    const fine = estremo === 'fine' ? nuova : this.fine();
    if (inizio && fine && fine.getTime() < inizio.getTime()) {
      this.ripristino.update((n) => n + 1);
      return;
    }
    (estremo === 'inizio' ? this.inizioChange : this.fineChange).emit(nuova);
    this.cambiato.emit();
  }
}
