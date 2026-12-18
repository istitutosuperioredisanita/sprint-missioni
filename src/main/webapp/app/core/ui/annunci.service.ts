import { LiveAnnouncer } from '@angular/cdk/a11y';
import { inject, Injectable } from '@angular/core';

/**
 * Annunci ai lettori di schermo (regione aria-live di CDK). Il titolo di una pagina appena aperta si annuncia con un
 * breve ritardo, perche' si completa con i dati caricati; un messaggio che arriva in quel tempo (es. "2 risultati")
 * si annuncia insieme al titolo, cosi' nessuno dei due copre l'altro.
 */
@Injectable({ providedIn: 'root' })
export class AnnunciService {
  private readonly live = inject(LiveAnnouncer);
  private pagina: string | null = null;
  private timer?: ReturnType<typeof setTimeout>;
  private messaggi: string[] = [];

  /** Titolo della pagina aperta: si annuncia dopo `attesaMs` dall'ultima chiamata (il titolo puo' ancora cambiare). */
  annunciaPagina(titolo: string, attesaMs: number): void {
    this.pagina = titolo;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.svuota(), attesaMs);
  }

  /** Messaggio (esito di una ricerca, di un'operazione): subito, oppure insieme al titolo della pagina in attesa. */
  annuncia(messaggio: string): void {
    if (this.pagina !== null) {
      this.messaggi.push(messaggio);
      return;
    }
    void this.live.announce(messaggio, 'polite');
  }

  private svuota(): void {
    const testo = [this.pagina, ...this.messaggi].filter(Boolean).join('. ');
    this.pagina = null;
    this.messaggi = [];
    if (testo) void this.live.announce(testo, 'polite');
  }
}
