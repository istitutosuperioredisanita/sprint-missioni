import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TranslatePipe } from "@ngx-translate/core";

/**
 * Indicatore di caricamento di Bootstrap Italia (`.progress-spinner`), annunciato ai lettori di schermo.
 *   <app-caricamento />                   32px, al centro dei riquadri in attesa dei dati
 *   <app-caricamento dimensione="xs" />   18px, accanto a un campo
 */
@Component({
  selector: "app-caricamento",
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "caricamento", role: "status" },
  template: `
    <span
      class="progress-spinner progress-spinner-active"
      [class.size-sm]="dimensione() === 'sm'"
      [class.caricamento--xs]="dimensione() === 'xs'"
    >
      <span class="visually-hidden">{{
        "global.caricamento" | translate
      }}</span>
    </span>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: none;
    }
    .caricamento--xs {
      width: 18px;
      height: 18px;
      border-width: 3px;
    }
  `,
})
export class CaricamentoComponent {
  readonly dimensione = input<"xs" | "sm">("sm");
}
