import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

/** Tipo di finestra: decide icona e colore del titolo. */
export type TipoMessaggio = 'messaggio' | 'ok' | 'errore' | 'richiesta';

export interface DatiMessaggio {
  tipo: TipoMessaggio;
  titolo: string;
  /** Testo del messaggio; puo' contenere HTML semplice (es. <br>). */
  contenuto: string;
  /** Con una richiesta compaiono Conferma e Annulla: Conferma esegue l'azione e chiude. */
  conferma?: () => void;
}

const ICONE: Record<TipoMessaggio, string> = {
  messaggio: 'info',
  ok: 'check_circle',
  errore: 'cancel',
  richiesta: 'help',
};

/** Finestra dei messaggi e delle conferme dell'applicazione (servizio UiService). */
@Component({
  selector: 'app-messaggio-dialog',
  imports: [MatIconModule, MatButtonModule, MatDialogModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="messaggio" [class]="'messaggio--' + dati.tipo">
      <button type="button" class="messaggio__chiudi" data-testid="chiudi-messaggio" aria-label="Chiudi" mat-dialog-close>
        <mat-icon>close</mat-icon>
      </button>
      <h2 mat-dialog-title class="messaggio__titolo">
        <mat-icon class="messaggio__icona" data-testid="icona-messaggio">{{ icona }}</mat-icon>
        <span [innerHTML]="dati.titolo"></span>
      </h2>
      <mat-dialog-content class="messaggio__testo" data-testid="testo-messaggio" [innerHTML]="dati.contenuto" />
      @if (dati.conferma) {
        <mat-dialog-actions align="end">
          <button mat-button type="button" mat-dialog-close data-testid="annulla-messaggio">Annulla</button>
          <button mat-flat-button type="button" data-testid="conferma-messaggio" (click)="conferma()">Conferma</button>
        </mat-dialog-actions>
      }
    </div>
  `,
  styles: `
    .messaggio {
      position: relative;
    }
    .messaggio__chiudi {
      position: absolute;
      top: 12px;
      right: 12px;
      width: 36px;
      height: 36px;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--mat-sys-on-surface-variant, #44474e);
      cursor: pointer;
      z-index: 1;
      &:hover,
      &:focus-visible {
        background: var(--mat-sys-surface-container-highest, #e2e2e5);
      }
    }
    .messaggio__titolo {
      display: flex;
      align-items: center;
      gap: 10px;
      padding-right: 56px;
    }
    .messaggio__icona {
      font-size: 26px;
      width: 26px;
      height: 26px;
      vertical-align: -6px;
    }
    .messaggio--errore .messaggio__icona {
      color: var(--mat-sys-error, #ba1a1a);
    }
    .messaggio--ok .messaggio__icona {
      color: #1b7a3d;
    }
    .messaggio--messaggio .messaggio__icona,
    .messaggio--richiesta .messaggio__icona {
      color: var(--mat-sys-primary, #40608b);
    }
    .messaggio__testo {
      overflow-wrap: anywhere;
    }
  `,
})
export class MessaggioDialogComponent {
  readonly dati = inject<DatiMessaggio>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<MessaggioDialogComponent>);
  readonly icona = ICONE[this.dati.tipo];

  conferma(): void {
    this.dati.conferma?.();
    this.ref.close(true);
  }
}
