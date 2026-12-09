import { DataItPipe } from '../../core/date/date-utils.service';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { MandatoAnticipo, Missione, RimborsoDaAnnullare } from '../../features/annullamenti/annullamenti.service';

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
  styleUrl: '../elenco/sezione.scss',
  styles: `
    .riepilogo {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: 10px 24px;
      margin: 0;
    }
    .riepilogo__voce {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .riepilogo__voce--larga {
      grid-column: 1 / -1;
    }
    dt {
      font-size: 12px;
      line-height: 16px;
      letter-spacing: 0.4px;
      color: var(--mat-sys-on-surface-variant, #44474e);
      font-weight: 500;
    }
    dd {
      margin: 0;
      font-size: 14px;
      line-height: 20px;
      white-space: pre-line;
      overflow-wrap: anywhere;
    }
    .sezione--finanziaria {
      --sezione: var(--mat-sys-tertiary, #8a5100);
    }
    .sezione--mandato {
      --sezione: var(--mat-sys-secondary, #565e71);
    }
  `,
  template: `
    @if (missione(); as m) {
      <section class="sezione">
        <h3 class="sezione__titolo">{{ 'missione.form.box-dati' | translate }}</h3>
        <div class="sezione__corpo">
          <dl class="riepilogo" data-testid="riepilogo-dati">
            @for (v of datiMissione(); track v.label) {
              <div class="riepilogo__voce" [class.riepilogo__voce--larga]="v.label === 'missione.form.oggetto' || v.label === 'missione.form.note'">
                <dt><span [innerHTML]="etichetta(v.label | translate)"></span></dt>
                <dd>
                  @switch (v.tipo) {
                    @case ('data') { {{ $any(v.value) | dataIt: 'dd/MM/yyyy' }} }
                    @case ('dataOra') { {{ $any(v.value) | dataIt: 'dd/MM/yyyy HH:mm' }} }
                    @default { {{ v.value }} }
                  }
                </dd>
              </div>
            }
          </dl>
        </div>
      </section>

      @if (datiFinanziari().length) {
        <section class="sezione sezione--finanziaria">
          <h3 class="sezione__titolo">{{ 'missione.form.box-dati-fin' | translate }}</h3>
          <div class="sezione__corpo">
            <dl class="riepilogo" data-testid="riepilogo-finanziari">
              @for (v of datiFinanziari(); track v.label) {
                <div class="riepilogo__voce">
                  <dt><span [innerHTML]="etichetta(v.label | translate)"></span></dt>
                  <dd>{{ v.value }}</dd>
                </div>
              }
            </dl>
          </div>
        </section>
      }

      @if (datiMandato().length) {
        <section class="sezione sezione--mandato">
          <h3 class="sezione__titolo">{{ 'ordine-missione.mandato.titolo-mandato-anticipo' | translate }}</h3>
          <div class="sezione__corpo">
            <dl class="riepilogo" data-testid="riepilogo-mandato">
              @for (v of datiMandato(); track v.label) {
                <div class="riepilogo__voce">
                  <dt><span [innerHTML]="etichetta(v.label | translate)"></span></dt>
                  <dd>
                    @switch (v.tipo) {
                      @case ('si-no') { {{ v.value === 'S' ? 'Sì' : 'No' }} }
                      @default { {{ v.value }} }
                    }
                  </dd>
                </div>
              }
            </dl>
          </div>
        </section>
      }

      @if (mezzi().length) {
        <section class="sezione">
          <h3 class="sezione__titolo">{{ 'missione.form.box-add-auth' | translate }}</h3>
          <div class="sezione__corpo">
            <dl class="riepilogo" data-testid="riepilogo-mezzi">
              @for (v of mezzi(); track v.label) {
                <div class="riepilogo__voce" [class.riepilogo__voce--larga]="v.tipo !== 'si-no'">
                  <dt><span [innerHTML]="etichetta(v.label | translate)"></span></dt>
                  <dd>{{ v.tipo === 'si-no' ? (v.value === 'S' ? 'Sì' : 'No') : v.value }}</dd>
                </div>
              }
            </dl>
          </div>
        </section>
      }
    }
  `,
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
  return v === null || v === undefined ? null : v.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
}

function siNo(v: string | undefined): string | null {
  return v === 'S' ? 'Sì' : v === 'N' ? 'No' : null;
}

/** L'obbligo di rientro conta solo se la missione dura piu' giorni (come dateInizioFineDiverse). */
function giorniDiversi(m: Missione): boolean {
  return !!m.dataInizioMissione && !!m.dataFineMissione && m.dataInizioMissione.slice(0, 10) !== m.dataFineMissione.slice(0, 10);
}
