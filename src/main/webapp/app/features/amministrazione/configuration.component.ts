import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { AmministrazioneService, ConfigurazionePrefisso, contiene, ordina } from './amministrazione.service';
import { IconaComponent } from '../../shared/icona/icona.component';
import { BarraAvanzamentoComponent } from '../../shared/caricamento/barra-avanzamento.component';

/**
 * Proprieta' di configurazione dell'applicazione (rotta '#/configuration', solo amministratori).
 * Chiamata 'configprops',
 * filtro sul testo e ordinamento per prefisso al clic sull'intestazione.
 */
@Component({
  selector: 'app-configuration',
  imports: [IconaComponent, FormField, MatFormFieldModule, MatInputModule, BarraAvanzamentoComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../../shared/elenco/sezione.scss', './amministrazione.scss'],
  template: `
    <section class="mat-typography">
      <div class="amm__testa">
        <h2 class="amm__titolo">{{ 'configuration.title' | translate }}</h2>
        <mat-form-field class="amm__filtro" subscriptSizing="dynamic">
          <mat-label>{{ 'configuration.filter' | translate }}</mat-label>
          <app-icona matIconPrefix class="icona" nome="search" />
          <input matInput [formField]="modulo.filter" data-testid="filtro" />
        </mat-form-field>
      </div>
      @if (loading()) {
        <app-barra-avanzamento />
      }
      <section class="sezione">
        <div class="amm__tabella-box">
          <table class="amm__tabella" data-testid="tabella">
            <thead>
              <tr>
                <th class="ordinabile" (click)="reverse.set(!reverse())">
                  {{ 'configuration.table.prefix' | translate }} {{ reverse() ? '▲' : '▼' }}
                </th>
                <th>{{ 'configuration.table.properties' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (entry of righe(); track entry.prefix) {
                <tr>
                  <td><strong>{{ entry.prefix }}</strong></td>
                  <td>
                    @for (p of proprieta(entry); track p.chiave) {
                      <div><span class="amm__chiave">{{ p.chiave }}</span> <span class="amm__valore">{{ p.valore }}</span></div>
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
  styles: `
    .amm__chiave { color: var(--mat-sys-on-surface-variant, #5d7083); }
    .amm__valore { font-family: monospace; word-break: break-all; }
  `,
})
export class ConfigurationComponent implements OnInit {
  private readonly service = inject(AmministrazioneService);

  readonly configuration = signal<ConfigurazionePrefisso[]>([]);
  private readonly ricerca = signal({ filter: '' });
  protected readonly modulo = form(this.ricerca);
  /** Testo digitato nel campo di ricerca. */
  readonly filter = computed(() => this.ricerca().filter);
  readonly reverse = signal(false);
  readonly loading = signal(true);

  readonly righe = computed(() =>
    ordina(this.configuration().filter((e) => contiene(e, this.filter())), 'prefix', this.reverse()),
  );

  ngOnInit(): void {
    this.service.configurazione().subscribe({
      next: (c) => {
        this.configuration.set(c);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  proprieta(entry: ConfigurazionePrefisso): { chiave: string; valore: string }[] {
    return Object.entries(entry.properties ?? {}).map(([chiave, v]) => ({
      chiave,
      valore: typeof v === 'object' ? JSON.stringify(v) : String(v),
    }));
  }
}
