import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import { HttpErrorResponse } from '@angular/common/http';
import { MatIconModule } from '@angular/material/icon';

import { AmministrazioneService, HealthCheck, StatoServizio } from './amministrazione.service';

/**
 * Controllo dello stato dei servizi (rotta '#/health', solo amministratori).
 * Chiamata 'health'; in caso di errore HTTP
 * mostra comunque il corpo della risposta (Spring restituisce 503 con il dettaglio quando un servizio e' DOWN).
 */
@Component({
  selector: 'app-health',
  imports: [MatIconModule, MatButtonModule, MatProgressBarModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../../shared/elenco/sezione.scss', './amministrazione.scss'],
  template: `
    <section class="mat-typography">
      <div class="amm__testa">
        <h2 class="amm__titolo">{{ 'health.title' | translate }}</h2>
        <button mat-flat-button type="button" (click)="refresh()" [disabled]="updatingHealth()" data-testid="aggiorna">
          <mat-icon class="icona">refresh</mat-icon>{{ 'health.refresh.button' | translate }}
        </button>
      </div>
      @if (updatingHealth()) {
        <mat-progress-bar mode="indeterminate" />
      }
      <section class="sezione">
        <div class="amm__tabella-box">
          <table class="amm__tabella" data-testid="tabella">
            <thead>
              <tr>
                <th>{{ 'health.table.service' | translate }}</th>
                <th>{{ 'health.table.status' | translate }}</th>
                <th>{{ 'health.stacktrace' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (s of servizi(); track s.nome) {
                <tr>
                  <td><span [innerHTML]="'health.indicator.' + s.nome | translate"></span></td>
                  <td>
                    <span class="amm__stato" [class.amm__stato--ok]="s.stato.status === 'UP'" [class.amm__stato--ko]="s.stato.status !== 'UP'">
                      <span [innerHTML]="'health.status.' + s.stato.status | translate"></span>
                    </span>
                  </td>
                  <td>
                    @if (s.stato.error) {
                      <button mat-icon-button type="button" (click)="apriErrore(s.nome)" [attr.aria-label]="'health.stacktrace' | translate">
                        <mat-icon>{{ aperto() === s.nome ? 'visibility_off' : 'visibility' }}</mat-icon>
                      </button>
                      @if (aperto() === s.nome) {
                        <pre class="amm__pre">{{ s.stato.error }}</pre>
                      }
                    }
                  </td>
                </tr>
              } @empty {
                @if (!updatingHealth()) {
                  <tr><td colspan="3" class="amm__nota">-</td></tr>
                }
              }
            </tbody>
          </table>
        </div>
      </section>
    </section>
  `,
})
export class HealthComponent implements OnInit {
  private readonly service = inject(AmministrazioneService);

  readonly updatingHealth = signal(true);
  readonly healthCheck = signal<HealthCheck>({});
  readonly aperto = signal<string | null>(null);

  /** Righe della tabella: tutte le chiavi tranne 'status'. */
  readonly servizi = computed(() =>
    Object.entries(this.healthCheck())
      .filter(([k, v]) => k !== 'status' && v && typeof v === 'object')
      .map(([nome, stato]) => ({ nome, stato: stato as StatoServizio })),
  );

  ngOnInit(): void {
    this.refresh();
  }

  refresh(): void {
    this.updatingHealth.set(true);
    this.service.health().subscribe({
      next: (data) => {
        this.healthCheck.set(data ?? {});
        this.updatingHealth.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.healthCheck.set(err.error && typeof err.error === 'object' ? err.error : {});
        this.updatingHealth.set(false);
      },
    });
  }

  apriErrore(nome: string): void {
    this.aperto.update((a) => (a === nome ? null : nome));
  }
}
