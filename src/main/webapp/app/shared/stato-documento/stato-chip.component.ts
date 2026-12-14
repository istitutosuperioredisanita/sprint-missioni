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
  styles: `
    :host {
      display: inline-flex;
      vertical-align: middle;
      max-width: 100%;
      --stato-sfondo: #e6e9f2;
      --stato-testo: #1a1c20;
      --stato-icona: #5d7083;
    }
    .chip {
      /* sola lettura: niente hover, altezza e margini di un'etichetta */
      height: auto;
      min-height: 28px;
      min-width: 0;
      max-width: 100%;
      margin: 0;
      padding: 2px 12px 2px 8px;
      gap: 6px;
      justify-content: flex-start;
      border-radius: 14px;
      border-color: transparent;
      background: var(--stato-sfondo);
      cursor: default;
    }
    .chip:not(:last-child) {
      margin-right: 0;
    }
    .chip:hover:not(.chip-disabled) {
      background: var(--stato-sfondo);
      border-color: transparent;
    }
    .chip .chip-label,
    .chip:hover:not(.chip-disabled) .chip-label {
      height: auto;
      transform: none;
      font-size: 14px;
      font-weight: 600;
      line-height: 20px;
      color: var(--stato-testo);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    app-icona {
      flex: none;
      width: 18px;
      height: 18px;
      color: var(--stato-icona);
    }
    :host(.stato-chip--confermato) {
      --stato-sfondo: #e6f2ff;
      --stato-testo: #003366;
      --stato-icona: #0066cc;
    }
    :host(.stato-chip--attesa) {
      --stato-sfondo: #fff1cc;
      --stato-testo: #4a3500;
      --stato-icona: #6b4d00;
    }
    :host(.stato-chip--ok) {
      --stato-sfondo: #d9f2e6;
      --stato-testo: #004d33;
      --stato-icona: #008055;
    }
    :host(.stato-chip--errore) {
      --stato-sfondo: #ffe5e9;
      --stato-testo: #6b0014;
      --stato-icona: #cc334d;
    }
  `,
})
export class StatoChipComponent {
  readonly testo = input<string | null | undefined>("");
  readonly tono = input<TonoStato>("neutro");
  readonly icona = input("radio_button_unchecked");
  /** Etichetta letta solo dai lettori di schermo prima del testo (es. "Stato"). */
  readonly etichetta = input<string | null>(null);
}
