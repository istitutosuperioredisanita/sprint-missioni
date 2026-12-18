import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { TranslatePipe } from "@ngx-translate/core";

/**
 * Barra di avanzamento di Bootstrap Italia (`.progress`).
 * Senza `valore` (o con null) e' indeterminata (`.progress-indeterminate`); con un valore 0-100 mostra la percentuale.
 *   <app-barra-avanzamento />                                 operazione in corso
 *   <app-barra-avanzamento [valore]="upload()" etichetta="…" /> avanzamento noto
 */
@Component({
  selector: "app-barra-avanzamento",
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: "barra-avanzamento",
    "[attr.data-modo]": "determinata() ? 'determinate' : 'indeterminate'",
  },
  template: `
    <div
      class="progress"
      [class.progress-indeterminate]="!determinata()"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      [attr.aria-valuenow]="determinata() ? percentuale() : null"
      [attr.aria-label]="etichetta() ?? ('global.caricamento' | translate)"
    >
      <div
        class="progress-bar"
        [style.width.%]="determinata() ? percentuale() : null"
      ></div>
    </div>
  `,
})
export class BarraAvanzamentoComponent {
  /** Percentuale 0-100; null o assente = barra indeterminata. */
  readonly valore = input<number | null | undefined>(null);
  /** Testo per i lettori di schermo (senza: "Caricamento in corso"). */
  readonly etichetta = input<string | null>(null);

  protected readonly determinata = computed(
    () => typeof this.valore() === "number",
  );
  protected readonly percentuale = computed(() =>
    Math.min(100, Math.max(0, Math.round(this.valore() ?? 0))),
  );
}
