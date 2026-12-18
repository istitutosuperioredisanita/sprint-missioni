import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { TranslatePipe } from '@ngx-translate/core';

import { AmministrazioneService, ConfigurazionePrefisso, contiene, ordina } from './amministrazione.service';
import { IconaComponent } from '../../shared/icona/icona.component';
import { BarraAvanzamentoComponent } from '../../shared/caricamento/barra-avanzamento.component';
import { CAMPI } from '../../shared/campo';

/**
 * Proprieta' di configurazione dell'applicazione (rotta '#/configuration', solo amministratori).
 * Chiamata 'configprops',
 * filtro sul testo e ordinamento per prefisso al clic sull'intestazione.
 */
@Component({
  selector: 'app-configuration',
  imports: [IconaComponent, FormField, ...CAMPI, BarraAvanzamentoComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './amministrazione.scss',
  templateUrl: './configuration.component.html',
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
