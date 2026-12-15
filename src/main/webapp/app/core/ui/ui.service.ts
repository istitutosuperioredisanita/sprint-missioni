import { Injectable, inject } from '@angular/core';
import { Dialog, DialogRef } from '@angular/cdk/dialog';

import { DatiMessaggio, MessaggioDialogComponent, TipoMessaggio } from './messaggio-dialog.component';
import { NotificheService } from './notifiche.service';

export { DURATA_NOTIFICA } from './notifiche.service';

/**
 * Messaggi e conferme dell'applicazione, con pulsanti Conferma / Annulla nella modale di Bootstrap Italia. Gli esiti positivi (ok, ok_message) sono invece una notifica che non
 * blocca la pagina; errori, avvisi e conferme restano finestre.
 */
@Injectable({ providedIn: 'root' })
export class UiService {
  private readonly dialog = inject(Dialog);
  private readonly notifiche = inject(NotificheService);

  modal(titolo: string, contenuto: string, callback?: (...args: unknown[]) => void, objectToCRUD?: unknown, tipo: TipoMessaggio = 'messaggio'): DialogRef<unknown, MessaggioDialogComponent> {
    const dati: DatiMessaggio = { tipo, titolo, contenuto: contenuto ?? '' };
    if (callback) {
      // l'oggetto passa alla callback solo se valorizzato
      dati.conferma = () => (objectToCRUD != null ? callback(objectToCRUD) : callback());
    }
    return this.dialog.open(MessaggioDialogComponent, {
      data: dati,
      width: 'min(440px, calc(100vw - 32px))',
      autoFocus: 'dialog',
      // il messaggio resta visibile anche se la pagina cambia (es. salva e torna alla home)
      closeOnNavigation: false,
      panelClass: ['finestra-pannello', 'app-messaggio'],
    });
  }

  message(message: string): void {
    this.modal('Messaggio', message, undefined, undefined, 'messaggio');
  }

  ok(): void {
    this.notifica('Operazione Effettuata');
  }

  ok_message(message: string): void {
    this.notifica(message);
  }

  /**
   * Notifica di esito positivo: non blocca la pagina, si chiude da sola dopo 6 secondi o con "Chiudi" e resta
   * visibile anche se la pagina cambia (es. salva e torna alla home).
   */
  private notifica(testo: string): void {
    this.notifiche.mostra(testo ?? '');
  }

  error(message: string): void {
    this.modal('Errore', message, undefined, undefined, 'errore');
  }

  confirm(message: string, callback: () => void): void {
    this.modal('Richiesta', message, callback, undefined, 'richiesta');
  }

  confirmCRUD(message: string, callback: (...args: unknown[]) => void, objectToCRUD?: unknown): void {
    this.modal('Richiesta', message, callback, objectToCRUD, 'richiesta');
  }
}
