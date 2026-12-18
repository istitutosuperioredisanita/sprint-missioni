import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { TranslatePipe } from '@ngx-translate/core';

import { AmministrazioneService, contiene, LIVELLI_LOG, Logger, ordina } from './amministrazione.service';
import { IconaComponent } from '../../shared/icona/icona.component';
import { BarraAvanzamentoComponent } from '../../shared/caricamento/barra-avanzamento.component';
import { CAMPI } from '../../shared/campo';

/**
 * Livelli dei logger (rotta '#/logs', solo amministratori).
 * GET 'app/rest/logs', cambio livello con PUT e rilettura dell'elenco.
 */
@Component({
  selector: 'app-logs',
  imports: [IconaComponent, FormField, ...CAMPI, BarraAvanzamentoComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './amministrazione.scss',
  templateUrl: './logs.component.html',
})
export class LogsComponent implements OnInit {
  private readonly service = inject(AmministrazioneService);

  readonly livelli = LIVELLI_LOG;
  readonly loggers = signal<Logger[]>([]);
  private readonly ricerca = signal({ filter: '' });
  protected readonly modulo = form(this.ricerca);
  /** Testo digitato nel campo di ricerca. */
  readonly filter = computed(() => this.ricerca().filter);
  readonly predicate = signal<string | null>(null);
  readonly reverse = signal(false);
  readonly loading = signal(true);

  readonly righe = computed(() => {
    const filtrati = this.loggers().filter((l) => contiene(l, this.filter()));
    const p = this.predicate();
    return p ? ordina(filtrati, p, this.reverse()) : filtrati;
  });

  ngOnInit(): void {
    this.carica();
  }

  ordinaPer(campo: string): void {
    this.predicate.set(campo);
    this.reverse.set(!this.reverse());
  }

  freccia(campo: string): string {
    return this.predicate() === campo ? (this.reverse() ? '▲' : '▼') : '';
  }

  changeLevel(name: string, level: string): void {
    this.service.cambiaLivello(name, level).subscribe(() => this.carica());
  }

  private carica(): void {
    this.service.loggers().subscribe({
      next: (l) => {
        this.loggers.set(l ?? []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
