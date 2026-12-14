import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { AmministrazioneService, Audit, ordina } from './amministrazione.service';
import { BarraAvanzamentoComponent } from '../../shared/caricamento/barra-avanzamento.component';

/** Data nel formato yyyy-MM-dd (come $filter('date')(d, "yyyy-MM-dd")). */
export function isoGiorno(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 'Da' iniziale: stesso giorno del mese precedente. */
export function mesePrecedente(oggi: Date): string {
  const d =
    oggi.getMonth() === 0
      ? new Date(oggi.getFullYear() - 1, 0, oggi.getDate())
      : new Date(oggi.getFullYear(), oggi.getMonth() - 1, oggi.getDate());
  return isoGiorno(d);
}

/** 'A' iniziale: domani, per includere la giornata corrente. */
export function domani(oggi: Date): string {
  return isoGiorno(new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() + 1));
}

/**
 * Eventi di audit (rotta '#/audits', solo amministratori).
 * Ricerca per intervallo di date su 'app/rest/audits/byDates',
 * ripetuta a ogni cambio di data, e ordinamento al clic sulle intestazioni.
 */
@Component({
  selector: 'app-audits',
  imports: [FormField, MatFormFieldModule, MatInputModule, BarraAvanzamentoComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../../shared/elenco/sezione.scss', './amministrazione.scss'],
  template: `
    <section class="mat-typography">
      <div class="amm__testa">
        <h2 class="amm__titolo">{{ 'audits.title' | translate }}</h2>
      </div>
      <section class="sezione sezione--ricerca">
        <h3 class="sezione__titolo">{{ 'audits.filter.title' | translate }}</h3>
        <div class="sezione__corpo amm__strumenti">
          <mat-form-field subscriptSizing="dynamic">
            <mat-label>{{ 'audits.filter.from' | translate }}</mat-label>
            <input matInput type="date" [formField]="periodo.da" (change)="onChangeDate()" data-testid="da" />
          </mat-form-field>
          <mat-form-field subscriptSizing="dynamic">
            <mat-label>{{ 'audits.filter.to' | translate }}</mat-label>
            <input matInput type="date" [formField]="periodo.a" (change)="onChangeDate()" data-testid="a" />
          </mat-form-field>
        </div>
      </section>
      @if (loading()) {
        <app-barra-avanzamento />
      }
      <section class="sezione">
        <div class="amm__tabella-box">
          <table class="amm__tabella" data-testid="tabella">
            <thead>
              <tr>
                <th class="ordinabile" (click)="ordinaPer('timestamp')">{{ 'audits.table.header.date' | translate }} {{ freccia('timestamp') }}</th>
                <th class="ordinabile" (click)="ordinaPer('principal')">{{ 'audits.table.header.principal' | translate }} {{ freccia('principal') }}</th>
                <th class="ordinabile" (click)="ordinaPer('type')">{{ 'audits.table.header.status' | translate }} {{ freccia('type') }}</th>
                <th class="ordinabile" (click)="ordinaPer('data.message')">{{ 'audits.table.header.data' | translate }} {{ freccia('data.message') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (audit of righe(); track $index) {
                <tr>
                  <td class="num">{{ data(audit.timestamp) }}</td>
                  <td><small>{{ audit.principal }}</small></td>
                  <td>{{ audit.type }}</td>
                  <td>
                    @if (audit.data?.message) {
                      <span>{{ audit.data?.message }}</span>
                    }
                    @if (audit.data?.remoteAddress) {
                      <span>{{ 'audits.table.data.remoteAddress' | translate }} {{ audit.data?.remoteAddress }}</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </section>
  `,
})
export class AuditsComponent implements OnInit {
  private readonly service = inject(AmministrazioneService);

  private readonly intervallo = signal({ da: mesePrecedente(new Date()), a: domani(new Date()) });
  protected readonly periodo = form(this.intervallo);
  readonly fromDate = computed(() => this.intervallo().da);
  readonly toDate = computed(() => this.intervallo().a);
  readonly audits = signal<Audit[]>([]);
  readonly predicate = signal<string | null>(null);
  readonly reverse = signal(false);
  readonly loading = signal(false);

  /** Eventi non filtrati, ordinati sulla colonna scelta. */
  readonly righe = computed(() => {
    const visibili = this.audits().filter((a) => !a.filtered);
    const p = this.predicate();
    return p ? ordina(visibili, p, this.reverse()) : visibili;
  });

  ngOnInit(): void {
    this.onChangeDate();
  }

  onChangeDate(): void {
    this.loading.set(true);
    this.service.audits(this.fromDate(), this.toDate()).subscribe({
      next: (a) => {
        this.audits.set(a ?? []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  ordinaPer(campo: string): void {
    this.predicate.set(campo);
    this.reverse.set(!this.reverse());
  }

  freccia(campo: string): string {
    return this.predicate() === campo ? (this.reverse() ? '▲' : '▼') : '';
  }

  /** Data e ora in formato medio. */
  data(ts?: string): string {
    if (!ts) {
      return '';
    }
    const d = new Date(ts);
    return isNaN(d.getTime()) ? ts : d.toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'medium' });
  }
}
