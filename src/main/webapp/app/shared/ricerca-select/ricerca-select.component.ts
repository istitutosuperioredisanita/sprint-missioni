import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, output, signal } from '@angular/core';
import { CAMPI } from '../campo';
import { IconaComponent } from '../icona/icona.component';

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
 * Selezione con ricerca nel testo, con l'aspetto dell'autocomplete di Bootstrap Italia: si scrive per filtrare l'elenco e si sceglie
 * una voce; con `azzerabile` compare il pulsante per svuotare (allow-clear).
 * valoreChange parte a ogni cambio (scelta o azzeramento), selezionato solo quando si sceglie una voce (on-select).
 */
@Component({
  selector: 'app-ricerca-select',
  imports: [IconaComponent, ...CAMPI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-campo class="ricerca" [etichetta]="etichetta()" [errore]="errore()">
      <input
        appCampo
        type="text"
        [attr.data-testid]="testid()"
        [value]="inModifica() ? filtro() : testoValore()"
        [disabled]="disabilitato()"
        [appSuggerimentiPer]="elenco"
        (focus)="inizia($event)"
        #campoTesto (input)="scrivi(campoTesto.value)"
      />
      @if (azzerabile() && valore() !== null && valore() !== undefined && valore() !== '' && !disabilitato()) {
        <button campoDopo type="button" class="btn btn-icona ricerca__azzera" aria-label="Svuota" (click)="azzera($event)">
          <app-icona nome="close" />
        </button>
      }
      <app-suggerimenti #elenco [etichetta]="etichetta()" (scelto)="scegli($event)" (chiuso)="inModifica.set(false)">
        @for (o of mostrate(); track o.valore) {
          <li [appSuggerimento]="o.valore">{{ o.testo }}</li>
        }
        @if (filtrate().length > mostrate().length) {
          <li appSuggerimento disabilitato class="ricerca__altri">Altri {{ filtrate().length - mostrate().length }} risultati: continua a scrivere per restringere la ricerca</li>
        }
      </app-suggerimenti>
    </app-campo>
  `,
  styles: `
    :host {
      display: block;
    }
    .ricerca {
      width: 100%;
    }
    .ricerca__azzera {
      color: #5d7083;
    }
    .ricerca__azzera app-icona {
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
  /** Errore da mostrare sotto il campo (es. obbligatorio non valorizzato). */
  readonly errore = input<string | null | undefined>(null);
  readonly azzerabile = input(true);
  readonly testid = input('');

  readonly valoreChange = output<V | null>();
  readonly selezionato = output<V>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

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

  protected scegli(scelto: unknown): void {
    const valore = scelto as V;
    this.inModifica.set(false);
    this.valoreChange.emit(valore);
    this.selezionato.emit(valore);
    this.notificaCambio();
  }

  protected azzera(event: Event): void {
    event.stopPropagation();
    this.inModifica.set(false);
    this.valoreChange.emit(null);
    this.notificaCambio();
  }

  /**
   * Evento change del browser sull'elemento, come per i campi nativi: la scelta da elenco non ne genera uno, e chi
   * segue le modifiche dell'utente (appTracciaModifiche) lo ascolta.
   */
  private notificaCambio(): void {
    this.host.dispatchEvent(new Event('change', { bubbles: true }));
  }
}
