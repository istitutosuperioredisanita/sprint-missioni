import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { ModificheService } from '../../core/routing/modifiche-non-salvate';
import { IconaComponent } from '../icona/icona.component';

/**
 * Stato del salvataggio nella barra dei pulsanti di ordine e rimborso: "Modifiche non salvate" mentre l'utente
 * cambia i dati, "Salvato alle 10:42" dopo un salvataggio riuscito. Annunciato dai lettori di schermo (role=status).
 */
@Component({
  selector: 'app-stato-salvataggio',
  imports: [IconaComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="stato" role="status" data-testid="stato-salvataggio">
      @if (modifiche.modificato()) {
        <span class="stato__voce stato__voce--modificato"><app-icona nome="edit" />{{ 'stato-salvataggio.modificato' | translate }}</span>
      } @else if (ora(); as o) {
        <span class="stato__voce stato__voce--salvato"><app-icona nome="check_circle" />{{ 'stato-salvataggio.salvato' | translate: { ora: o } }}</span>
      }
    </span>
  `,
})
export class StatoSalvataggioComponent {
  protected readonly modifiche = inject(ModificheService);
  /** Documento della pagina (es. "ordine-12"); null per un documento nuovo, mai salvato. */
  readonly chiave = input<string | null>(null);

  protected readonly ora = computed(() => {
    const d = this.modifiche.ultimoSalvataggio(this.chiave());
    return d ? d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : null;
  });
}
