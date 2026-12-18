import { DataItPipe } from '../../core/date/date-utils.service';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { MandatoAnticipo, Missione, RimborsoDaAnnullare } from '../../features/annullamenti/annullamenti.service';
import { formattaEuro } from '../../core/formato/formato';

/** Una riga etichetta/valore; le righe senza valore non vengono mostrate. */
interface Voce {
  label: string;
  value: unknown;
  tipo?: 'data' | 'dataOra' | 'si-no';
}

const TIPI_MISSIONE: Record<string, string> = { I: 'Italia', E: 'Estera' };
const TRATTAMENTI: Record<string, string> = { R: 'Rimborso Documentato', T: 'Trattamento Alternativo di Missione' };

/**
 * Dati dell'ordine o del rimborso da annullare, in sola lettura: missione, dati finanziari,
 * mandato dell'anticipo e mezzi di trasporto.
 */
@Component({
  selector: 'app-riepilogo-missione',
  imports: [TranslatePipe, DataItPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './riepilogo-missione.component.html',
})
export class RiepilogoMissioneComponent {
  /** Ordine o rimborso collegato all'annullamento. */
  readonly missione = input<Missione | RimborsoDaAnnullare | null | undefined>(null);
  /** Mandato dell'anticipo (ordine) o dati di anticipo ricevuto (rimborso). */
  readonly mandato = input<MandatoAnticipo | null>(null);
  /** Etichette delle date: 'ordine-missione' o 'rimborso-missione'. */
  readonly prefissoDate = input<'ordine-missione' | 'rimborso-missione'>('ordine-missione');

  /** In sola lettura l'asterisco dei campi obbligatori non serve. */
  etichetta(testo: string): string {
    return testo.replace(/\s*\*\s*$/, '');
  }

  readonly datiMissione = computed<Voce[]>(() => {
    const m = this.missione();
    if (!m) return [];
    const estera = m.tipoMissione === 'E';
    const p = this.prefissoDate();
    return pieni([
      { label: 'missione.form.numero', value: m.anno && m.numero ? `${m.anno}/${m.numero}` : null },
      { label: 'missione.form.data-inserimento', value: m.dataInserimento, tipo: 'data' },
      { label: 'missione.form.tipo-missione', value: TIPI_MISSIONE[m.tipoMissione ?? ''] ?? m.tipoMissione },
      { label: 'missione.form.trattamento', value: estera ? (TRATTAMENTI[m.trattamento ?? ''] ?? m.trattamento) : null },
      { label: 'missione.form.nazione', value: estera ? m.nazione : null },
      { label: 'missione.form.destinazione', value: m.destinazione },
      { label: `${p}.form.data-inizio`, value: m.dataInizioMissione, tipo: 'dataOra' },
      { label: `${p}.form.data-fine`, value: m.dataFineMissione, tipo: 'dataOra' },
      { label: 'ordine-missione.form.obbligo-rientro', value: giorniDiversi(m) ? siNo(m.obbligoRientro) : null },
      { label: 'missione.form.oggetto', value: m.oggetto },
      { label: 'missione.form.note', value: m.note },
    ]);
  });

  readonly datiFinanziari = computed<Voce[]>(() => {
    const m = this.missione();
    if (!m) return [];
    return pieni([
      { label: 'missione.form.cds-spesa', value: m.cdsSpesa },
      { label: 'missione.form.uo-spesa', value: m.uoSpesa },
      { label: 'missione.form.cdr-spesa', value: m.cdrSpesa },
      { label: 'missione.form.modulo', value: m.pgProgetto },
      { label: 'missione.form.gae', value: m.gae },
      { label: 'missione.form.voce', value: m.voce },
      { label: 'missione.form.anno-impegno', value: m.esercizioOriginaleObbligazione },
      { label: 'missione.form.numero-impegno', value: m.pgObbligazione },
      { label: 'missione.form.cup', value: m.cup },
      { label: 'ordine-missione.form.missione-gratuita', value: m.missioneGratuita ? siNo(m.missioneGratuita) : null },
      { label: 'missione.form.cds-competenza', value: m.cdsCompetenza },
      { label: 'missione.form.uo-competenza', value: m.uoCompetenza },
    ]);
  });

  readonly datiMandato = computed<Voce[]>(() => {
    const a = this.mandato();
    if (!a) return [];
    return pieni([
      { label: 'rimborso-missione.form.modalita-pagamento', value: a.modpag },
      { label: 'IBAN', value: a.iban },
      { label: 'rimborso-missione.form.anticipo-ricevuto', value: a.anticipoRicevuto, tipo: 'si-no' },
      { label: 'rimborso-missione.form.anno-mandato', value: a.anticipoAnnoMandato },
      { label: 'rimborso-missione.form.numero-mandato', value: a.anticipoNumeroMandato },
      { label: 'rimborso-missione.form.importo-mandato', value: euro(a.anticipoImporto) },
    ]);
  });

  readonly mezzi = computed<Voce[]>(() => {
    const m = this.missione();
    if (!m) return [];
    return pieni([
      { label: 'ordine-missione.form.utilizzo-taxi', value: m.utilizzoTaxi, tipo: 'si-no' },
      { label: 'ordine-missione.form.note-utilizzo-taxi-noleggio', value: m.noteUtilizzoTaxiNoleggio },
    ]);
  });
}

function pieni(voci: Voce[]): Voce[] {
  return voci.filter((v) => v.value !== null && v.value !== undefined && v.value !== '');
}

function euro(v: number | null | undefined): string | null {
  return formattaEuro(v, true);
}

function siNo(v: string | undefined): string | null {
  return v === 'S' ? 'Sì' : v === 'N' ? 'No' : null;
}

/** L'obbligo di rientro conta solo se la missione dura piu' giorni (come dateInizioFineDiverse). */
function giorniDiversi(m: Missione): boolean {
  return !!m.dataInizioMissione && !!m.dataFineMissione && m.dataInizioMissione.slice(0, 10) !== m.dataFineMissione.slice(0, 10);
}
