import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, output, signal } from '@angular/core';
import { CAMPI } from '../campo';
import { IconaComponent } from '../icona/icona.component';
import { normalizza, segmenti } from '../../core/formato/formato';

/** Voce dell'elenco: valore (codice o id) e testo mostrato. */
export interface OpzioneRicerca<V extends string | number = string | number> {
  valore: V;
  testo: string;
}

const MAX_MOSTRATE = 200;

/**
 * Selezione con ricerca nel testo, con l'aspetto dell'autocomplete di Bootstrap Italia: si scrive per filtrare l'elenco e si sceglie
 * una voce; con `azzerabile` compare il pulsante per svuotare (allow-clear).
 * valoreChange parte a ogni cambio (scelta o azzeramento), selezionato solo quando si sceglie una voce (on-select).
 */
@Component({
  selector: 'app-ricerca-select',
  imports: [IconaComponent, ...CAMPI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ricerca-select.component.html',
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

  /** Parole scritte (senza maiuscole ne' accenti), per filtrare ed evidenziare. */
  private readonly parole = computed(() => (this.inModifica() ? normalizza(this.filtro()).split(/\s+/).filter(Boolean) : []));

  protected evidenzia(testo: string) {
    return segmenti(testo, this.parole());
  }

  protected readonly filtrate = computed(() => {
    const parole = this.parole();
    const tutte = this.opzioni() ?? [];
    return parole.length ? tutte.filter((o) => parole.every((p) => normalizza(o.testo).includes(p))) : tutte;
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
