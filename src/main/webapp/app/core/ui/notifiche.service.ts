import { Injectable, signal } from '@angular/core';

/** Durata della notifica di esito positivo, in millisecondi. */
export const DURATA_NOTIFICA = 6000;

/** Notifica mostrata da app-notifica; il testo puo' contenere HTML semplice, come le finestre dei messaggi. */
export interface Notifica {
  id: number;
  testo: string;
}

/**
 * Notifiche di esito positivo (UiService.ok e ok_message): una alla volta, come prima; la nuova sostituisce quella
 * aperta. Si chiudono da sole dopo DURATA_NOTIFICA o con "Chiudi" e restano visibili cambiando pagina.
 */
@Injectable({ providedIn: 'root' })
export class NotificheService {
  private prossimo = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  readonly corrente = signal<Notifica | null>(null);

  mostra(testo: string, durata = DURATA_NOTIFICA): void {
    clearTimeout(this.timer);
    const notifica = { id: ++this.prossimo, testo: testo ?? '' };
    this.corrente.set(notifica);
    this.timer = setTimeout(() => this.chiudi(notifica.id), durata);
  }

  /** Chiude la notifica (solo quella indicata, se c'e' l'id). */
  chiudi(id?: number): void {
    const c = this.corrente();
    if (!c || (id !== undefined && c.id !== id)) return;
    clearTimeout(this.timer);
    this.corrente.set(null);
  }
}
