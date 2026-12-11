import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';

/** Voce dell'elenco: valore (codice o id) e testo mostrato. */
export interface OpzioneRicerca<V extends string | number = string | number> {
  valore: V;
  testo: string;
}

const MAX_MOSTRATE = 200;

function normalizza(testo: string): string {
  return testo.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Selezione con ricerca nel testo : si scrive per filtrare l'elenco e si sceglie
 * una voce; con `azzerabile` compare il pulsante per svuotare (allow-clear).
 * valoreChange parte a ogni cambio (scelta o azzeramento), selezionato solo quando si sceglie una voce (on-select).
 */
@Component({
  selector: 'app-ricerca-select',
  imports: [MatIconModule, MatAutocompleteModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-form-field subscriptSizing="dynamic" class="ricerca">
      <mat-label>{{ etichetta() }}</mat-label>
      <input
        matInput
        type="text"
        autocomplete="off"
        [attr.data-testid]="testid()"
        [value]="inModifica() ? filtro() : testoValore()"
        [disabled]="disabilitato()"
        [matAutocomplete]="auto"
        (focus)="inizia($event)"
        #campoTesto (input)="scrivi(campoTesto.value)"
      />
      @if (azzerabile() && valore() !== null && valore() !== undefined && valore() !== '' && !disabilitato()) {
        <button matIconSuffix mat-icon-button type="button" class="ricerca__azzera" aria-label="Svuota" (click)="azzera($event)">
          <mat-icon>close</mat-icon>
        </button>
      }
      <mat-autocomplete #auto="matAutocomplete" (optionSelected)="scegli($event.option.value)" (closed)="inModifica.set(false)">
        @for (o of mostrate(); track o.valore) {
          <mat-option [value]="o.valore">{{ o.testo }}</mat-option>
        }
        @if (filtrate().length > mostrate().length) {
          <mat-option disabled class="ricerca__altri">Altri {{ filtrate().length - mostrate().length }} risultati: continua a scrivere per restringere la ricerca</mat-option>
        }
      </mat-autocomplete>
    </mat-form-field>
  `,
  styles: `
    :host {
      display: block;
    }
    .ricerca {
      width: 100%;
    }
    .ricerca__azzera {
      color: var(--mat-sys-on-surface-variant, #44474e);
    }
    .ricerca__azzera .mat-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
    }
    .ricerca__altri {
      font-style: italic;
      font-size: 12px;
    }
  `,
})
export class RicercaSelectComponent<V extends string | number = string | number> {
  readonly etichetta = input.required<string>();
  readonly opzioni = input<OpzioneRicerca<V>[] | null | undefined>([]);
  /** Valore scelto: il suo tipo (codice testuale o id numerico) e' anche quello degli eventi. */
  readonly valore = input<V | null | undefined>(null);
  readonly disabilitato = input(false);
  readonly azzerabile = input(true);
  readonly testid = input('');

  readonly valoreChange = output<V | null>();
  readonly selezionato = output<V>();

  protected readonly inModifica = signal(false);
  protected readonly filtro = signal('');

  protected readonly testoValore = computed(() => {
    const v = this.valore();
    if (v === null || v === undefined || v === '') return '';
    return (this.opzioni() ?? []).find((o) => String(o.valore) === String(v))?.testo ?? '';
  });

  protected readonly filtrate = computed(() => {
    const parole = normalizza(this.filtro()).split(/\s+/).filter(Boolean);
    const tutte = this.opzioni() ?? [];
    return parole.length && this.inModifica() ? tutte.filter((o) => parole.every((p) => normalizza(o.testo).includes(p))) : tutte;
  });
  protected readonly mostrate = computed(() => this.filtrate().slice(0, MAX_MOSTRATE));

  protected inizia(event: FocusEvent): void {
    this.filtro.set('');
    (event.target as HTMLInputElement).select();
  }

  protected scrivi(testo: string): void {
    this.filtro.set(testo);
    this.inModifica.set(true);
  }

  protected scegli(valore: V): void {
    this.inModifica.set(false);
    this.valoreChange.emit(valore);
    this.selezionato.emit(valore);
  }

  protected azzera(event: Event): void {
    event.stopPropagation();
    this.inModifica.set(false);
    this.valoreChange.emit(null);
  }
}
