import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import { CAMPI } from '../campo';

type Estremo = 'inizio' | 'fine';

const due = (n: number) => String(n).padStart(2, '0');

/** Valore dell'input come Date (null se vuoto o non valido). */
function comeData(valore: Date | string | null | undefined): Date | null {
  if (valore === null || valore === undefined || valore === '') return null;
  const data = valore instanceof Date ? valore : new Date(valore);
  return isNaN(data.getTime()) ? null : data;
}

/**
 * Data e ora di inizio e fine.
 * La fine non puo' precedere l'inizio: una scelta che lo violerebbe viene rifiutata.
 */
@Component({
  selector: 'app-intervallo-date-ora',
  imports: [...CAMPI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './intervallo-date-ora.component.html',
})
export class IntervalloDateOraComponent {
  /** Data e ora di inizio: anche come testo ISO, come arriva dal server. */
  readonly inizio = input<Date | null, Date | string | null | undefined>(null, { transform: comeData });
  readonly fine = input<Date | null, Date | string | null | undefined>(null, { transform: comeData });
  readonly etichettaInizio = input('');
  readonly etichettaFine = input('');
  readonly disabilitato = input(false);
  /** Errori da mostrare sotto le date (es. obbligatorie non valorizzate). */
  readonly erroreInizio = input<string | null | undefined>(null);
  readonly erroreFine = input<string | null | undefined>(null);

  readonly inizioChange = output<Date>();
  readonly fineChange = output<Date>();
  /** Dopo ogni modifica accettata. */
  readonly cambiato = output<void>();

  /** Cambia a ogni rifiuto: ricrea i campi, che tornano al valore valido. */
  protected readonly ripristino = signal(0);

  protected ora(d: Date | null): string {
    return d ? `${due(d.getHours())}:${due(d.getMinutes())}` : '';
  }

  protected cambiaData(estremo: Estremo, data: Date | null): void {
    if (!data) return;
    const attuale = estremo === 'inizio' ? this.inizio() : this.fine();
    const nuova = new Date(data.getFullYear(), data.getMonth(), data.getDate(), attuale?.getHours() ?? 0, attuale?.getMinutes() ?? 0);
    this.applica(estremo, nuova);
  }

  protected cambiaOra(estremo: Estremo, testo: string): void {
    const attuale = estremo === 'inizio' ? this.inizio() : this.fine();
    // ora nel formato 24 ore (DD/MM/YYYY HH:mm): 8:30, 08:30 o 08.30
    const m = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(testo);
    if (!attuale || !m || Number(m[1]) > 23 || Number(m[2]) > 59) {
      this.ripristino.update((n) => n + 1);
      return;
    }
    this.applica(estremo, new Date(attuale.getFullYear(), attuale.getMonth(), attuale.getDate(), Number(m[1]), Number(m[2])));
  }

  private applica(estremo: Estremo, nuova: Date): void {
    const inizio = estremo === 'inizio' ? nuova : this.inizio();
    const fine = estremo === 'fine' ? nuova : this.fine();
    if (inizio && fine && fine.getTime() < inizio.getTime()) {
      this.ripristino.update((n) => n + 1);
      return;
    }
    (estremo === 'inizio' ? this.inizioChange : this.fineChange).emit(nuova);
    this.cambiato.emit();
  }
}
