import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { IconaComponent } from '../../shared/icona/icona.component';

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
  imports: [IconaComponent, MatDialogModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="messaggio" [class]="'messaggio--' + dati.tipo">
      <button type="button" class="btn btn-icona messaggio__chiudi" data-testid="chiudi-messaggio" aria-label="Chiudi" mat-dialog-close>
        <app-icona nome="close" />
      </button>
      <h2 mat-dialog-title class="messaggio__titolo">
        <app-icona class="messaggio__icona" data-testid="icona-messaggio" [nome]="icona" />
        <span [innerHTML]="dati.titolo"></span>
      </h2>
      <mat-dialog-content class="messaggio__testo" data-testid="testo-messaggio" [innerHTML]="dati.contenuto" />
      @if (dati.conferma) {
        <mat-dialog-actions align="end">
          <button class="btn btn-outline-primary btn-xs" type="button" mat-dialog-close data-testid="annulla-messaggio">Annulla</button>
          <button class="btn btn-primary btn-xs" type="button" data-testid="conferma-messaggio" (click)="conferma()">Conferma</button>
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
      top: 16px;
      right: 16px;
      z-index: 1;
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
    /* colori di stato di Bootstrap Italia */
    .messaggio--errore .messaggio__icona {
      color: #cc334d;
    }
    .messaggio--ok .messaggio__icona {
      color: #008055;
    }
    .messaggio--messaggio .messaggio__icona,
    .messaggio--richiesta .messaggio__icona {
      color: #0066cc;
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
