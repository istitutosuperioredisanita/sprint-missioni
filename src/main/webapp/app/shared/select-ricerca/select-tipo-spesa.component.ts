import { ChangeDetectionStrategy, Component, computed, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';

import { TipoSpesa } from '../../core/modelli/modelli';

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
 * Tendina "Tipologia spesa" con il campo di ricerca in cima.
 * Usata nei dettagli di spesa dell'ordine e del rimborso.
 */
@Component({
  selector: 'app-select-tipo-spesa',
  imports: [MatFormFieldModule, MatIconModule, MatSelectModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-form-field class="tipo-spesa" subscriptSizing="dynamic">
      <mat-label><span [innerHTML]="etichetta() | translate"></span></mat-label>
      <mat-select [value]="valore()" (selectionChange)="cambio.emit($event.value)" [disabled]="disabilitato()"
                  (openedChange)="aperta($event)" panelClass="tipo-spesa__pannello" data-testid="tipo-spesa">
        <div class="tipo-spesa__ricerca">
          <mat-icon aria-hidden="true">search</mat-icon>
          <input #campo type="text" data-testid="tipo-spesa-cerca" autocomplete="off" (keydown)="tasto($event)"
                 [value]="ricerca()" (input)="ricerca.set($any($event.target).value)"
                 [attr.aria-label]="'global.form.cerca' | translate" [placeholder]="'global.form.cerca' | translate" />
        </div>
        @for (t of filtrati(); track t.cd_ti_spesa) {
          <mat-option [value]="t.cd_ti_spesa">{{ t.ds_ti_spesa }}</mat-option>
        } @empty {
          <p class="tipo-spesa__vuoto">{{ 'global.form.nessun-risultato' | translate }}</p>
        }
      </mat-select>
    </mat-form-field>
  `,
  styles: `
    :host {
      display: block;
    }
    .tipo-spesa {
      width: 100%;
    }
    .tipo-spesa__ricerca {
      position: sticky;
      top: 0;
      z-index: 1;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 16px;
      border-bottom: 1px solid var(--mat-sys-outline-variant, #c4c6d0);
      background: var(--mat-sys-surface-container, #eceef4);
      mat-icon {
        color: var(--mat-sys-on-surface-variant, #44474e);
      }
      input {
        flex: 1;
        min-width: 0;
        border: 0;
        outline: 0;
        background: transparent;
        font: inherit;
        font-size: 16px;
        color: inherit;
      }
    }
    .tipo-spesa__vuoto {
      margin: 0;
      padding: 12px 16px;
      color: var(--mat-sys-on-surface-variant, #44474e);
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
  readonly filtrati = computed(() => filtraTipiSpesa(this.tipi(), this.ricerca(), this.valore()));

  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('campo');

  /** All'apertura il cursore va nel campo di ricerca; alla chiusura la ricerca si azzera. */
  aperta(aperto: boolean): void {
    if (aperto) setTimeout(() => this.campo()?.nativeElement.focus());
    else this.ricerca.set('');
  }

  /**
   * I tasti scritti nella ricerca non devono arrivare alla tendina (spazio e lettere sceglierebbero un'opzione);
   * frecce, Invio, Tab ed Esc continuano a muoversi tra le opzioni e a chiudere.
   */
  tasto(e: KeyboardEvent): void {
    if (!['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Tab'].includes(e.key)) e.stopPropagation();
  }
}
