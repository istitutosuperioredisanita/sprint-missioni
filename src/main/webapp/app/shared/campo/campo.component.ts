import { ChangeDetectionStrategy, Component, computed, Directive, ElementRef, inject, input, signal } from '@angular/core';
import { FieldTree } from '@angular/forms/signals';

let prossimoId = 0;
/** Id univoco per un controllo o un messaggio dei moduli. */
export const nuovoIdCampo = (prefisso = 'campo') => `${prefisso}-${prossimoId++}`;

/**
 * Campo dei moduli di Bootstrap Italia (.form-group): etichetta sopra il controllo, controllo, testo di aiuto
 * (.form-text) ed errori (.form-feedback). Lo script di Bootstrap Italia non si usa: l'etichetta resta sempre
 * sopra il campo (classe active).
 *
 * Contenuto:
 * - il controllo: `<input appCampo>`, `<textarea appCampo>`, `<select appCampo>` o `<app-data>`;
 * - davanti o dopo il controllo, elementi con `campoPrima` / `campoDopo` (icone, pulsanti, "€");
 * - errori in elementi con `campoErrore`: con `[campo]` (il FieldTree del controllo) compaiono solo quando il
 *   valore non e' valido e il campo e' stato toccato, come prima; senza, sempre;
 * - aiuto in un elemento con `campoAiuto`.
 */
@Component({
  selector: 'app-campo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'form-group campo',
    '[class.campo--errore]': 'inErrore()',
    '[class.campo--disabilitato]': 'disabilitato()',
  },
  templateUrl: './campo.component.html',
})
export class CampoComponent {
  readonly etichetta = input<string | null | undefined>('');
  /** Campo del modulo (signal forms): decide quando mostrare gli errori. */
  readonly campo = input<FieldTree<unknown> | null | undefined>(null);
  /** Errore deciso dalla pagina (es. campo obbligatorio vuoto al salvataggio): bordo rosso e messaggio sotto il campo. */
  readonly errore = input<string | null | undefined>(null);

  readonly idEtichetta = nuovoIdCampo('etichetta');
  readonly idAiuto = nuovoIdCampo('aiuto');
  readonly idErrori = nuovoIdCampo('errori');
  /** Id del controllo, per l'etichetta (for): lo registra il controllo. */
  readonly idControllo = signal<string | null>(null);
  readonly disabilitato = signal(false);

  /**
   * Il campo collegato ([campo]) non e' valido ed e' stato toccato, oppure la pagina ha indicato un errore: bordo rosso,
   * errori al posto dell'aiuto.
   */
  readonly inErrore = computed(() => {
    if (this.errore()) return true;
    const stato = this.campo()?.();
    return !!stato && stato.invalid() && stato.touched();
  });
  /** Messaggi campoErrore nella pagina: con [campo] solo se inErrore, senza sempre (li mostra chi usa il campo). */
  readonly mostraErrori = computed(() => !this.campo() || this.inErrore());

  /** aria-describedby del controllo: errori se il campo e' in errore, altrimenti aiuto ed eventuali errori. */
  readonly descrittoDa = computed(() => (this.inErrore() ? this.idErrori : this.campo() ? this.idAiuto : `${this.idAiuto} ${this.idErrori}`));
}

/**
 * Controllo nativo dentro app-campo: aggiunge le classi di Bootstrap Italia (.form-control, .form-select), l'id per
 * l'etichetta e i collegamenti ARIA ad aiuto ed errori.
 */
@Directive({
  selector: 'input[appCampo], textarea[appCampo], select[appCampo]',
  host: {
    '[id]': 'id',
    '[class.form-control]': '!select',
    '[class.form-select]': 'select',
    '[class.is-invalid]': '!!contenitore?.inErrore()',
    '[attr.aria-describedby]': 'contenitore?.descrittoDa() ?? null',
    '[attr.aria-invalid]': "contenitore?.inErrore() ? 'true' : null",
  },
})
export class CampoDirective {
  protected readonly contenitore = inject(CampoComponent, { optional: true });
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly select = this.elemento.tagName === 'SELECT';
  readonly id = this.elemento.id || nuovoIdCampo();

  constructor() {
    this.contenitore?.idControllo.set(this.id);
  }
}
