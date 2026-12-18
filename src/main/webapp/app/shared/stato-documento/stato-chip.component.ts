import { ChangeDetectionStrategy, Component, input } from "@angular/core";

import { TonoStato } from "./stato-documento";
import { IconaComponent } from "../icona/icona.component";

/**
 * Chip di Bootstrap Italia (`.chip`, sola lettura) con icona e colore dello stato di un documento.
 * Il colore dipende dal tono (classe `stato-chip--<tono>` sull'elemento).
 */
@Component({
  selector: "app-stato-chip",
  imports: [IconaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "[class]": "'stato-chip stato-chip--' + tono()" },
  template: `
    <span class="chip chip-simple">
      <app-icona [nome]="icona()" />
      <span class="chip-label">
        @if (etichetta()) {
          <span class="visually-hidden">{{ etichetta() }}: </span>
        }
        {{ testo() }}
      </span>
    </span>
  `,
})
export class StatoChipComponent {
  readonly testo = input<string | null | undefined>("");
  readonly tono = input<TonoStato>("neutro");
  readonly icona = input("radio_button_unchecked");
  /** Etichetta letta solo dai lettori di schermo prima del testo (es. "Stato"). */
  readonly etichetta = input<string | null>(null);
}
