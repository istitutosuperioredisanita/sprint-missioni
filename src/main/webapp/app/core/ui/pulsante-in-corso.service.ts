import { Injectable, signal } from '@angular/core';

/** Tempo massimo fra il clic e l'inizio dell'operazione perche' l'operazione sia di quel pulsante. */
const RITARDO_MAX_MS = 1500;

/**
 * Indicatore dentro il pulsante premuto ("Salva in bozza", "Ricerca", "Invia"...) mentre l'operazione che ha avviato
 * e' in corso, al posto del riquadro "Operazione in corso" in fondo allo schermo. Funziona per tutti i pulsanti
 * `.btn` senza cambiare i template: si ricorda l'ultimo pulsante premuto e, se l'operazione parte subito dopo ed il
 * pulsante e' ancora nella pagina, gli aggiunge la classe `in-corso` (rotella al posto dell'icona, niente altri clic)
 * e `aria-busy`. Senza un pulsante (operazione avviata da una finestra ormai chiusa, o da un caricamento) resta il
 * riquadro "Operazione in corso".
 */
@Injectable({ providedIn: 'root' })
export class PulsanteInCorsoService {
  /** Un pulsante sta mostrando l'operazione in corso. */
  readonly attivo = signal(false);
  private ultimoClic: { pulsante: HTMLElement; quando: number } | null = null;
  private pulsante: HTMLElement | null = null;
  private avviato = false;

  avvia(): void {
    if (this.avviato) return;
    this.avviato = true;
    // fase di cattura: si registra il pulsante prima che il suo gestore avvii l'operazione
    document.addEventListener(
      'click',
      (e) => {
        const pulsante = (e.target as Element | null)?.closest?.<HTMLElement>('button.btn, a.btn');
        this.ultimoClic = pulsante ? { pulsante, quando: performance.now() } : null;
      },
      true,
    );
  }

  /** Stato dell'operazione globale ('salvataggio' dello stato dell'applicazione). */
  operazione(inCorso: boolean): void {
    if (inCorso) this.inizia();
    else this.finisci();
  }

  private inizia(): void {
    if (this.pulsante) return;
    const clic = this.ultimoClic;
    if (!clic || performance.now() - clic.quando > RITARDO_MAX_MS || !clic.pulsante.isConnected) return;
    this.pulsante = clic.pulsante;
    this.pulsante.classList.add('in-corso');
    this.pulsante.setAttribute('aria-busy', 'true');
    this.attivo.set(true);
  }

  private finisci(): void {
    this.ultimoClic = null;
    if (!this.pulsante) return;
    this.pulsante.classList.remove('in-corso');
    this.pulsante.removeAttribute('aria-busy');
    this.pulsante = null;
    this.attivo.set(false);
  }
}
