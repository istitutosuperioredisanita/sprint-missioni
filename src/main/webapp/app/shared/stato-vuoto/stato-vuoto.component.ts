import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { IconaComponent } from '../icona/icona.component';

/**
 * Stato vuoto di un elenco: icona, titolo, spiegazione e le azioni per uscirne (contenuto del componente, es.
 * "Togli i filtri" o "Nuovo ordine"). Annunciato dai lettori di schermo (role=status) quando compare.
 */
@Component({
  selector: 'app-stato-vuoto',
  imports: [IconaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vuoto" role="status">
      <span class="vuoto__icona" aria-hidden="true"><app-icona [nome]="icona()" /></span>
      <p class="vuoto__titolo">{{ titolo() }}</p>
      @if (testo()) {
        <p class="vuoto__testo">{{ testo() }}</p>
      }
      <div class="vuoto__azioni"><ng-content /></div>
    </div>
  `,
})
export class StatoVuotoComponent {
  readonly icona = input('search_off');
  readonly titolo = input.required<string>();
  readonly testo = input<string | null>(null);
}
