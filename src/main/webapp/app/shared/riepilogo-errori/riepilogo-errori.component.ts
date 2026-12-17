import { afterRenderEffect, ChangeDetectionStrategy, Component, ElementRef, inject, input, untracked } from '@angular/core';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';


/** Errore di un campo: dove si trova (selettore CSS, di solito il data-testid) e cosa non va. */
export interface ErroreCampo {
  campo: string;
  messaggio: string;
}

/** Campo obbligatorio da controllare: si considera solo se `attivo` (visibile e modificabile dall'utente). */
export interface CampoObbligatorio {
  campo: string;
  etichetta: string;
  valore: unknown;
  attivo?: boolean;
}

/** Selettore di un elemento dal suo data-testid. */
export const perTestid = (testid: string) => `[data-testid="${testid}"]`;

function vuoto(valore: unknown): boolean {
  return valore === null || valore === undefined || (typeof valore === 'string' && valore.trim() === '');
}

/**
 * Errori dei campi obbligatori non valorizzati, nell'ordine in cui compaiono nella pagina. L'etichetta e' quella
 * del campo, senza l'asterisco che segna gli obbligatori.
 */
export function campiObbligatoriMancanti(campi: CampoObbligatorio[], translate: TranslateService): ErroreCampo[] {
  return campi
    .filter((c) => c.attivo !== false && vuoto(c.valore))
    .map((c) => ({
      campo: c.campo,
      messaggio: translate.instant('riepilogo-errori.obbligatorio', { campo: c.etichetta.replace(/\s*\*\s*$/, '') }) as string,
    }));
}

/** Messaggio dell'errore di un campo, per mostrarlo anche sotto il campo stesso ([errore] di app-campo). */
export function erroreDi(errori: ErroreCampo[], campo: string): string | null {
  return errori.find((e) => e.campo === campo)?.messaggio ?? null;
}

const movimentoRidotto = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Porta l'utente sul campo: lo scorre al centro dello schermo e gli da' il focus. */
export function vaiAlCampo(selettore: string): void {
  const trovato = document.querySelector<HTMLElement>(selettore);
  if (!trovato) return;
  const controllo = trovato.matches('input, textarea, select, button')
    ? trovato
    : (trovato.querySelector<HTMLElement>('input:not([type=hidden]), textarea, select, button') ?? trovato);
  controllo.scrollIntoView({ block: 'center', behavior: movimentoRidotto() ? 'auto' : 'smooth' });
  controllo.focus({ preventScroll: true });
}

/**
 * Riepilogo degli errori del modulo (linee guida di design AGID): compare sopra il modulo quando un salvataggio non
 * puo' partire, elenca tutti i campi da sistemare e porta a ciascuno con un clic. A ogni tentativo il riepilogo
 * riceve il focus, cosi' anche chi usa un lettore di schermo sa subito cosa correggere; man mano che i campi si
 * sistemano le voci spariscono.
 */
@Component({
  selector: 'app-riepilogo-errori',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (errori().length) {
      <div class="alert alert-danger riepilogo" role="alert" tabindex="-1" data-testid="riepilogo-errori">
        <!-- l'icona dell'avviso la disegna Bootstrap Italia (alert-danger) -->
        <p class="riepilogo__titolo">
          @if (errori().length === 1) {
            {{ 'riepilogo-errori.titolo-uno' | translate }}
          } @else {
            {{ 'riepilogo-errori.titolo-piu' | translate: { numero: errori().length } }}
          }
        </p>
        <ul class="riepilogo__elenco">
          @for (e of errori(); track e.campo) {
            <li>
              <button type="button" class="riepilogo__link" (click)="vai(e.campo)">{{ e.messaggio }}</button>
            </li>
          }
        </ul>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .riepilogo {
      margin-bottom: 16px;
      scroll-margin-top: 96px;
    }
    .riepilogo:focus {
      outline: 2px solid #ff9900;
      outline-offset: 2px;
    }
    .riepilogo__titolo {
      margin: 0 0 8px;
      font-weight: 700;
    }
    .riepilogo__elenco {
      margin: 0;
      padding-left: 20px;
    }
    .riepilogo__link {
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      text-align: left;
      text-decoration: underline;
      cursor: pointer;
    }
    .riepilogo__link:hover,
    .riepilogo__link:focus-visible {
      text-decoration-thickness: 2px;
    }
  `,
})
export class RiepilogoErroriComponent {
  readonly errori = input<ErroreCampo[]>([]);
  /** Cresce a ogni tentativo di salvataggio: se ci sono errori il riepilogo riceve il focus. */
  readonly tentativo = input(0);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    afterRenderEffect(() => {
      if (!this.tentativo()) return;
      if (!untracked(this.errori).length) return;
      const riquadro = this.host.querySelector<HTMLElement>('.riepilogo');
      riquadro?.scrollIntoView({ block: 'start', behavior: movimentoRidotto() ? 'auto' : 'smooth' });
      riquadro?.focus({ preventScroll: true });
    });
  }

  protected vai(campo: string): void {
    vaiAlCampo(campo);
  }
}
