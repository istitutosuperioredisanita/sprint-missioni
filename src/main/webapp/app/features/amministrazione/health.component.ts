import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { HttpErrorResponse } from '@angular/common/http';

import { AmministrazioneService, HealthCheck, StatoServizio } from './amministrazione.service';
import { IconaComponent } from '../../shared/icona/icona.component';
import { BarraAvanzamentoComponent } from '../../shared/caricamento/barra-avanzamento.component';

/**
 * Controllo dello stato dei servizi (rotta '#/health', solo amministratori).
 * Chiamata 'health'; in caso di errore HTTP
 * mostra comunque il corpo della risposta (Spring restituisce 503 con il dettaglio quando un servizio e' DOWN).
 */
@Component({
  selector: 'app-health',
  imports: [IconaComponent, BarraAvanzamentoComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './amministrazione.scss',
  templateUrl: './health.component.html',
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
