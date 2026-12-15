import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { TipoSpesa } from '../../core/modelli/modelli';
import { CAMPI } from '../campo';
import { IconaComponent } from '../icona/icona.component';

/** Minuscolo e senza accenti, per cercare "pasto" in "Pasto" o "citta" in "Città". */
const normalizza = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/**
 * Tipi di spesa che contengono tutte le parole cercate
 * nella descrizione. Il tipo scelto resta sempre in elenco, cosi' la tendina continua a mostrarlo.
 */
export function filtraTipiSpesa(tipi: TipoSpesa[], ricerca: string, scelto?: string | null): TipoSpesa[] {
  const parole = normalizza(ricerca).split(/\s+/).filter(Boolean);
  if (!parole.length) return tipi;
  return tipi.filter((t) => t.cd_ti_spesa === scelto || parole.every((p) => normalizza(`${t.ds_ti_spesa} ${t.cd_ti_spesa}`).includes(p)));
}

/**
 * Campo "Tipologia spesa" con ricerca, come l'autocomplete di Bootstrap Italia: mostra il tipo scelto; scrivendo
 * l'elenco si restringe ai tipi che contengono tutte le parole. Usato nei dettagli di spesa dell'ordine e del rimborso.
 */
@Component({
  selector: 'app-select-tipo-spesa',
  imports: [IconaComponent, ...CAMPI, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-campo class="tipo-spesa" [etichetta]="etichetta() | translate">
      <app-icona campoPrima class="tipo-spesa__icona" nome="search" />
      <input #campo appCampo type="text" data-testid="tipo-spesa" [disabled]="disabilitato()"
             [value]="inRicerca() ? ricerca() : descrizioneScelta()" [placeholder]="'global.form.cerca' | translate"
             [appSuggerimentiPer]="elenco" (focus)="inizia(campo)" (input)="cerca(campo.value)" />
      @if (inRicerca() && !filtrati().length) {
        <span campoAiuto class="tipo-spesa__vuoto" aria-live="polite">{{ 'global.form.nessun-risultato' | translate }}</span>
      }
      <app-suggerimenti #elenco [etichetta]="etichetta() | translate" (scelto)="scegli($event)" (chiuso)="chiuso()">
        @for (t of filtrati(); track t.cd_ti_spesa) {
          <li [appSuggerimento]="t.cd_ti_spesa">{{ t.ds_ti_spesa }}</li>
        }
      </app-suggerimenti>
    </app-campo>
  `,
  styles: `
    :host {
      display: block;
    }
    .tipo-spesa__icona {
      color: #5d7083;
    }
  `,
})
export class SelectTipoSpesaComponent {
  readonly tipi = input.required<TipoSpesa[]>();
  readonly valore = input<string | null | undefined>(null);
  readonly disabilitato = input(false);
  readonly etichetta = input.required<string>();
  readonly cambio = output<string>();

  readonly ricerca = signal('');
  /** Si sta scrivendo una ricerca: il campo mostra il testo scritto invece del tipo scelto. */
  readonly inRicerca = signal(false);
  readonly filtrati = computed(() => filtraTipiSpesa(this.tipi(), this.inRicerca() ? this.ricerca() : '', this.valore()));
  readonly descrizioneScelta = computed(() => this.tipi().find((t) => t.cd_ti_spesa === this.valore())?.ds_ti_spesa ?? '');

  /** Al fuoco si seleziona il testo: si scrive subito la ricerca. */
  inizia(campo: HTMLInputElement): void {
    campo.select();
  }

  cerca(testo: string): void {
    this.ricerca.set(testo);
    this.inRicerca.set(true);
  }

  scegli(scelto: unknown): void {
    const codice = String(scelto);
    this.chiuso();
    this.cambio.emit(codice);
  }

  /** Chiuso l'elenco la ricerca si azzera e il campo torna a mostrare il tipo scelto. */
  chiuso(): void {
    this.ricerca.set('');
    this.inRicerca.set(false);
  }
}
