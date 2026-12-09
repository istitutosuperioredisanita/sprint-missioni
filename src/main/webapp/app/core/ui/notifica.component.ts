import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MAT_SNACK_BAR_DATA, MatSnackBarModule, MatSnackBarRef } from '@angular/material/snack-bar';

/** Testo della notifica; puo' contenere HTML semplice, come le finestre dei messaggi. */
export interface DatiNotifica {
  testo: string;
}

/**
 * Notifica di esito positivo (UiService.ok e ok_message): snackbar Material in basso, con icona e "Chiudi",
 * che non blocca la pagina e si chiude da sola. Errori, avvisi e conferme restano finestre di dialogo.
 */
@Component({
  selector: 'app-notifica',
  imports: [MatButtonModule, MatIconModule, MatSnackBarModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="notifica" data-testid="notifica">
      <mat-icon class="notifica__icona" aria-hidden="true">check_circle</mat-icon>
      <span matSnackBarLabel class="notifica__testo" data-testid="testo-notifica" [innerHTML]="dati.testo"></span>
      <span matSnackBarActions>
        <button mat-button matSnackBarAction type="button" data-testid="chiudi-notifica" (click)="ref.dismissWithAction()">Chiudi</button>
      </span>
    </div>
  `,
  styles: `
    .notifica {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .notifica__icona {
      flex: none;
      color: #9fdca6;
    }
    .notifica__testo {
      flex: 1 1 auto;
    }
  `,
})
export class NotificaComponent {
  protected readonly dati = inject<DatiNotifica>(MAT_SNACK_BAR_DATA);
  protected readonly ref = inject(MatSnackBarRef<NotificaComponent>);
}
