import { Injectable, inject } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';

import { DatiNotifica, NotificaComponent } from './notifica.component';
import { DatiMessaggio, MessaggioDialogComponent, TipoMessaggio } from './messaggio-dialog.component';

/** Durata della notifica di esito positivo, in millisecondi. */
export const DURATA_NOTIFICA = 6000;

/**
 * Messaggi e conferme dell'applicazione, con pulsanti Conferma / Annulla in una finestra Angular Material. Gli esiti positivi (ok, ok_message) sono invece una notifica (snackbar) che non
 * blocca la pagina; errori, avvisi e conferme restano finestre.
 */
@Injectable({ providedIn: 'root' })
export class UiService {
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  modal(titolo: string, contenuto: string, callback?: (...args: unknown[]) => void, objectToCRUD?: unknown, tipo: TipoMessaggio = 'messaggio'): MatDialogRef<MessaggioDialogComponent> {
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
      panelClass: 'app-messaggio',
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
    const dati: DatiNotifica = { testo: testo ?? '' };
    this.snackBar.openFromComponent(NotificaComponent, {
      data: dati,
      duration: DURATA_NOTIFICA,
      horizontalPosition: 'center',
      verticalPosition: 'bottom',
      politeness: 'polite',
      panelClass: 'notifica-pannello',
    });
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
