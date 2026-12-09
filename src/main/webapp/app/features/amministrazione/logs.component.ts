import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';

import { AmministrazioneService, contiene, LIVELLI_LOG, Logger, ordina } from './amministrazione.service';

/**
 * Livelli dei logger (rotta '#/logs', solo amministratori).
 * GET 'app/rest/logs', cambio livello con PUT e rilettura dell'elenco.
 */
@Component({
  selector: 'app-logs',
  imports: [MatIconModule, FormField, MatButtonToggleModule, MatFormFieldModule, MatInputModule, MatProgressBarModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../../shared/elenco/sezione.scss', './amministrazione.scss'],
  template: `
    <section class="mat-typography">
      <div class="amm__testa">
        <h2 class="amm__titolo">{{ 'logs.title' | translate }}</h2>
        <mat-form-field class="amm__filtro" subscriptSizing="dynamic">
          <mat-label>{{ 'logs.filter' | translate }}</mat-label>
          <mat-icon matIconPrefix class="icona">search</mat-icon>
          <input matInput [formField]="modulo.filter" data-testid="filtro" />
        </mat-form-field>
      </div>
      <p class="amm__nota" data-testid="totale">{{ 'logs.nbloggers' | translate: { total: loggers().length } }}</p>
      @if (loading()) {
        <mat-progress-bar mode="indeterminate" />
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
              @for (logger of righe(); track logger.name) {
                <tr>
                  <td><small>{{ logger.name }}</small></td>
                  <td>
                    <mat-button-toggle-group hideSingleSelectionIndicator [value]="logger.level" (change)="changeLevel(logger.name, $event.value)"
                      [attr.aria-label]="logger.name" class="livelli">
                      @for (l of livelli; track l) {
                        <mat-button-toggle [value]="l" [class]="'livello livello--' + l">{{ l }}</mat-button-toggle>
                      }
                    </mat-button-toggle-group>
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
    .livelli { --mat-standard-button-toggle-height: 28px; font-size: 12px; }
    .livello.mat-button-toggle-checked.livello--TRACE { background: #ffdad6; color: #410002; }
    .livello.mat-button-toggle-checked.livello--DEBUG { background: #ffe08a; color: #3d2e00; }
    .livello.mat-button-toggle-checked.livello--INFO { background: #cfe5ff; color: #001d36; }
    .livello.mat-button-toggle-checked.livello--WARN { background: #c8ecd0; color: #0b3a1a; }
    .livello.mat-button-toggle-checked.livello--ERROR { background: #012c54; color: #fff; }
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
