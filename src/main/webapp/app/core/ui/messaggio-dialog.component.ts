import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';

import { IconaComponent } from '../../shared/icona/icona.component';
import { FinestraComponent } from './finestra.component';

/** Tipo di finestra: decide icona e colore del titolo. */
export type TipoMessaggio = 'messaggio' | 'ok' | 'errore' | 'richiesta';

export interface DatiMessaggio {
  tipo: TipoMessaggio;
  titolo: string;
  /** Testo del messaggio; puo' contenere HTML semplice (es. <br>). */
  contenuto: string;
  /** Con una richiesta compaiono Conferma e Annulla: Conferma esegue l'azione e chiude. */
  conferma?: () => void;
  /** Testi dei pulsanti di una richiesta (predefiniti: Conferma, Annulla). */
  etichettaConferma?: string;
  etichettaAnnulla?: string;
}

const ICONE: Record<TipoMessaggio, string> = {
  messaggio: 'info',
  ok: 'check_circle',
  errore: 'cancel',
  richiesta: 'help',
};

/** Finestra dei messaggi e delle conferme dell'applicazione (servizio UiService), modale di Bootstrap Italia. */
@Component({
  selector: 'app-messaggio-dialog',
  imports: [IconaComponent, FinestraComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-finestra [class]="'messaggio messaggio--' + dati.tipo" [titolo]="dati.titolo" testidChiudi="chiudi-messaggio">
      <app-icona finestra-icona class="messaggio__icona" data-testid="icona-messaggio" [nome]="icona" />
      <div class="messaggio__testo" data-testid="testo-messaggio" [innerHTML]="dati.contenuto"></div>
      @if (dati.conferma) {
        <div finestra-azioni class="messaggio__azioni">
          <button class="btn btn-outline-primary btn-xs" type="button" data-testid="annulla-messaggio" (click)="ref.close(false)">{{ dati.etichettaAnnulla ?? 'Annulla' }}</button>
          <button class="btn btn-primary btn-xs" type="button" data-testid="conferma-messaggio" (click)="conferma()">{{ dati.etichettaConferma ?? 'Conferma' }}</button>
        </div>
      }
    </app-finestra>
  `,
  styles: `
    .messaggio__icona {
      flex: none;
      width: 26px;
      height: 26px;
    }
    .messaggio__azioni {
      display: flex;
      gap: 8px;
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
  `,
})
export class MessaggioDialogComponent {
  readonly dati = inject<DatiMessaggio>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<boolean, MessaggioDialogComponent>);
  readonly icona = ICONE[this.dati.tipo];

  conferma(): void {
    this.dati.conferma?.();
    this.ref.close(true);
  }
}
