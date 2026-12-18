import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

/**
 * Segnaposto grigi con la forma del contenuto in arrivo (skeleton), al posto dello spinner: la pagina non "salta"
 * quando arrivano i dati e si capisce subito cosa comparira'. Annunciato come "Caricamento in corso".
 *   <app-scheletro tipo="tabella" [righe]="5" />   risultati di un elenco
 *   <app-scheletro tipo="sezioni" />               sezioni di un documento (ordine, rimborso)
 *   <app-scheletro tipo="riquadri" />              riquadri della home
 *   <app-scheletro tipo="riga" />                  una sezione breve (allegati)
 */
@Component({
  selector: 'app-scheletro',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'status', '[attr.data-tipo]': 'tipo()' },
  templateUrl: './scheletro.component.html',
  styleUrl: './scheletro.component.scss',
})
export class ScheletroComponent {
  readonly tipo = input<'tabella' | 'sezioni' | 'riquadri' | 'riga'>('riga');
  /** Righe della tabella, sezioni o riquadri da mostrare. */
  readonly righe = input(3);

  protected readonly colonne = [12, 22, 18, 14, 16];
  protected readonly elenco = computed(() => Array.from({ length: this.righe() }, (_, i) => i));
}
