import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { AmministrazioneService, contiene, LIVELLI_LOG, Logger, ordina } from './amministrazione.service';
import { IconaComponent } from '../../shared/icona/icona.component';
import { BarraAvanzamentoComponent } from '../../shared/caricamento/barra-avanzamento.component';

/**
 * Livelli dei logger (rotta '#/logs', solo amministratori).
 * GET 'app/rest/logs', cambio livello con PUT e rilettura dell'elenco.
 */
@Component({
  selector: 'app-logs',
  imports: [IconaComponent, FormField, MatFormFieldModule, MatInputModule, BarraAvanzamentoComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../../shared/elenco/sezione.scss', './amministrazione.scss'],
  template: `
    <section class="mat-typography">
      <div class="amm__testa">
        <h2 class="amm__titolo">{{ 'logs.title' | translate }}</h2>
        <mat-form-field class="amm__filtro" subscriptSizing="dynamic">
          <mat-label>{{ 'logs.filter' | translate }}</mat-label>
          <app-icona matIconPrefix class="icona" nome="search" />
          <input matInput [formField]="modulo.filter" data-testid="filtro" />
        </mat-form-field>
      </div>
      <p class="amm__nota" data-testid="totale">{{ 'logs.nbloggers' | translate: { total: loggers().length } }}</p>
      @if (loading()) {
        <app-barra-avanzamento />
      }
      <section class="sezione">
        <div class="amm__tabella-box">
          <table class="amm__tabella" data-testid="tabella">
            <thead>
              <tr>
                <th class="ordinabile" (click)="ordinaPer('name')">{{ 'logs.table.name' | translate }} {{ freccia('name') }}</th>
                <th class="ordinabile" (click)="ordinaPer('level')">{{ 'logs.table.level' | translate }} {{ freccia('level') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (logger of righe(); track logger.name; let i = $index) {
                <tr>
                  <td><small>{{ logger.name }}</small></td>
                  <td>
                    <!-- livelli: radio nativi nel gruppo di pulsanti di Bootstrap Italia (.btn-check + label.btn), frecce da tastiera -->
                    <div class="btn-group livelli" role="radiogroup" [attr.aria-label]="logger.name">
                      @for (l of livelli; track l) {
                        <input type="radio" class="btn-check" [name]="'livello-' + i" [id]="'livello-' + i + '-' + l" [value]="l"
                               [checked]="logger.level === l" (change)="changeLevel(logger.name, l)" />
                        <label [class]="'btn btn-xs livello livello--' + l" [for]="'livello-' + i + '-' + l">{{ l }}</label>
                      }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </section>
  `,
  styles: `
    .livelli { flex-wrap: wrap; }
    .livello { min-width: 56px; font-size: 12px; border: 1px solid #0066cc; color: #0066cc; background: #fff; }
    .livello:hover { background: #e6f2ff; color: #004d99; }
    .btn-check:checked + .livello--TRACE { background: #ffdad6; border-color: #ba1a1a; color: #410002; }
    .btn-check:checked + .livello--DEBUG { background: #ffe08a; border-color: #6b4d00; color: #3d2e00; }
    .btn-check:checked + .livello--INFO { background: #cfe5ff; border-color: #0066cc; color: #001d36; }
    .btn-check:checked + .livello--WARN { background: #c8ecd0; border-color: #008055; color: #0b3a1a; }
    .btn-check:checked + .livello--ERROR,
    .btn-check:checked + .livello--OFF { background: #012c54; border-color: #012c54; color: #fff; }
    .btn-check:focus-visible + .livello { box-shadow: 0 0 0 2px #fff, 0 0 0 5px #000; }
  `,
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
