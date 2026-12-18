import { afterRenderEffect, ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { IconaComponent } from '../icona/icona.component';

/** Voce dell'indice: id dell'elemento della sezione nella pagina, titolo e campi obbligatori ancora vuoti. */
export interface VoceIndice {
  id: string;
  /** Chiave di traduzione (o testo) del titolo. */
  titolo: string;
  /** Campi obbligatori vuoti nella sezione; undefined per le sezioni senza campi obbligatori. */
  mancanti?: number;
}

/**
 * Indice delle sezioni delle pagine lunghe (ordine e rimborso): sta a sinistra e resta visibile mentre si scorre.
 * Per ogni sezione mostra se i campi obbligatori sono completi (spunta verde) o quanti ne mancano (in rosso dopo un
 * tentativo di salvataggio) ed evidenzia la sezione visibile. Con il documento firmato (definitivo, anche se poi
 * annullato) tutte le sezioni hanno la spunta verde. Un clic porta alla sezione e sposta il focus sul titolo.
 */
@Component({
  selector: 'app-indice-sezioni',
  imports: [IconaComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './indice-sezioni.component.html',
  styleUrl: './indice-sezioni.component.scss',
})
export class IndiceSezioniComponent {
  readonly voci = input.required<VoceIndice[]>();
  /** Tentativi di salvataggio: dal primo, le sezioni con campi mancanti diventano rosse. */
  readonly tentativo = input(0);
  /**
   * Documento firmato (approvato e definitivo, anche se poi annullato): ogni sezione ha la spunta verde, anche quelle
   * senza campi obbligatori e quelle non piu' modificabili. Prima della firma l'indice segue i campi compilati.
   */
  readonly completo = input(false);

  /** Campi mancanti da mostrare per la voce: 0 per tutte quando il documento e' completo. */
  protected mancanti(v: VoceIndice): number | undefined {
    return this.completo() ? 0 : v.mancanti;
  }

  /** Sezione piu' in alto fra quelle visibili. */
  protected readonly attiva = signal<string | null>(null);
  private osservatore: IntersectionObserver | null = null;
  private readonly visibili = new Set<string>();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.osservatore?.disconnect());
    // le sezioni compaiono e spariscono con i dati: si osservano di nuovo quando cambia l'elenco
    afterRenderEffect(() => this.osserva(this.voci().map((v) => v.id)));
  }

  protected vai(id: string): void {
    const sezione = document.getElementById(id);
    if (!sezione) return;
    const lento = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sezione.scrollIntoView({ behavior: lento ? 'smooth' : 'auto', block: 'start' });
    // focus sul titolo della sezione (o sulla sezione), senza un secondo scorrimento
    const titolo = sezione.querySelector<HTMLElement>('h2, h3, h4') ?? sezione;
    if (!titolo.hasAttribute('tabindex')) titolo.setAttribute('tabindex', '-1');
    titolo.focus({ preventScroll: true });
    this.attiva.set(id);
  }

  private osserva(ids: string[]): void {
    this.osservatore?.disconnect();
    this.visibili.clear();
    if (typeof IntersectionObserver === 'undefined') return;
    // una sezione e' "visibile" quando occupa la parte alta della finestra (sotto la riga dell'indice)
    this.osservatore = new IntersectionObserver(
      (voci) => {
        for (const v of voci) {
          if (v.isIntersecting) this.visibili.add(v.target.id);
          else this.visibili.delete(v.target.id);
        }
        const prima = ids.find((id) => this.visibili.has(id));
        if (prima) this.attiva.set(prima);
      },
      { rootMargin: '-80px 0px -55% 0px' },
    );
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) this.osservatore.observe(el);
    }
  }
}

/**
 * Campi mancanti da mostrare per una sezione con campi obbligatori: il conteggio se la sezione si puo' modificare;
 * in una non modificabile solo "completa" (0) quando e' tutto compilato, altrimenti niente (un campo vuoto non si
 * puo' piu' correggere).
 */
export function mancantiVoce(mancanti: number, modificabile: boolean): number | undefined {
  return modificabile || mancanti === 0 ? mancanti : undefined;
}

/**
 * Campi obbligatori vuoti per sezione. `sezioni` dice in quale sezione sta ciascun campo (selettore, come in
 * ErroreCampo.campo); i campi in nessuna sezione non si contano.
 */
export function mancantiPerSezione(mancanti: readonly { campo: string }[], sezioni: Record<string, readonly string[]>): Record<string, number> {
  const conteggio: Record<string, number> = {};
  for (const id of Object.keys(sezioni)) conteggio[id] = 0;
  for (const m of mancanti) {
    const id = Object.keys(sezioni).find((s) => sezioni[s].includes(m.campo));
    if (id) conteggio[id]++;
  }
  return conteggio;
}
