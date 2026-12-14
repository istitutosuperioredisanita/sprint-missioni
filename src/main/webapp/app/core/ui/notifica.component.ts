import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_SNACK_BAR_DATA, MatSnackBarModule, MatSnackBarRef } from '@angular/material/snack-bar';
import { IconaComponent } from '../../shared/icona/icona.component';

/** Testo della notifica; puo' contenere HTML semplice, come le finestre dei messaggi. */
export interface DatiNotifica {
  testo: string;
}

/**
 * Notifica di esito positivo (UiService.ok e ok_message): snackbar Material in basso con l'aspetto delle notification di Bootstrap Italia (bianca, bordo e icona verdi), con "Chiudi",
 * che non blocca la pagina e si chiude da sola. Errori, avvisi e conferme restano finestre di dialogo.
 */
@Component({
  selector: 'app-notifica',
  imports: [IconaComponent, MatSnackBarModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="notifica" data-testid="notifica">
      <app-icona class="notifica__icona" nome="check_circle" />
      <span matSnackBarLabel class="notifica__testo" data-testid="testo-notifica" [innerHTML]="dati.testo"></span>
      <span matSnackBarActions>
        <button class="btn btn-xs notifica__chiudi" matSnackBarAction type="button" data-testid="chiudi-notifica" (click)="ref.dismissWithAction()">Chiudi</button>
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
      color: #008055;
    }
    .notifica__testo {
      flex: 1 1 auto;
    }
    .notifica__chiudi {
      color: #0066cc;
      font-weight: 600;
      text-decoration: underline;
      background: transparent;
      border: 0;
    }
    .notifica__chiudi:hover {
      color: #004d99;
    }
  `,
})
export class NotificaComponent {
  protected readonly dati = inject<DatiNotifica>(MAT_SNACK_BAR_DATA);
  protected readonly ref = inject(MatSnackBarRef<NotificaComponent>);
}
