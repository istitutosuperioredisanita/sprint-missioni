import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { TranslatePipe } from '@ngx-translate/core';

import { AmministrazioneService, Audit, ordina } from './amministrazione.service';
import { BarraAvanzamentoComponent } from '../../shared/caricamento/barra-avanzamento.component';
import { CAMPI } from '../../shared/campo';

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
  imports: [FormField, ...CAMPI, BarraAvanzamentoComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './amministrazione.scss',
  templateUrl: './audits.component.html',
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
