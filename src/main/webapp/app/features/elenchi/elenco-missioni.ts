import { DatePipe } from '@angular/common';
import { Directive, inject, Signal } from '@angular/core';

import { ColonnaExcel } from '../../core/excel/excel-export.service';
import { ColonnaMissione } from '../../shared/elenco/tabella-missioni.component';
import { aspettoStatoDocumento, statoRespinto } from '../../shared/stato-documento/stato-documento';
import { ElencoBase } from './elenco-base';
import { ElenchiService, OrdineMissione } from './elenchi.service';

/** Testi dell'elenco: ordini o rimborsi. */
export interface TestiElencoMissioni {
  /** Prefisso delle traduzioni delle date della missione ('ordine-missione' o 'rimborso-missione'). */
  prefisso: 'ordine-missione' | 'rimborso-missione';
  tipo: 'ordine' | 'rimborso';
  /** Stampa: "dell' Ordine di Missione", ... */
  erroreStampa: string;
  /** Excel: nome del file, del foglio, titolo, documento al singolare/plurale e testo dell'errore. */
  file: string;
  foglio: string;
  titolo: string;
  singolare: string;
  plurale: string;
  erroreExcel: string;
}

/**
 * Parti comuni all'elenco degli ordini e a quello dei rimborsi: stato della riga, colonne comuni della tabella e
 * dell'Excel, stampa ed esportazione. Le colonne proprie di ciascun elenco (anticipo, ordine del rimborso) le
 * aggiunge la pagina.
 */
@Directive()
export abstract class ElencoMissioniBase<T extends OrdineMissione, F extends object> extends ElencoBase<T, F> {
  protected readonly service = inject(ElenchiService);
  private readonly datePipe = inject(DatePipe);

  protected abstract readonly testi: TestiElencoMissioni;
  /** Colonne uid e UO: solo quando non c'e' un dipendente selezionato. */
  abstract readonly mostraUtente: Signal<boolean>;

  /** Stato della riga; per un documento respinto lo stato del respingimento (es. "Respinto da Uo Spesa"). */
  protected descrizioneStato(d: T): string | undefined {
    const respinto = statoRespinto(d);
    return respinto ? (this.translateService.instant(respinto) as string) : d.decodeStato;
  }

  /** Colonne iniziali della tabella, uguali nei due elenchi: anno, numero, data, utente, stato, destinazione, oggetto. */
  protected colonneIniziali(): ColonnaMissione<T>[] {
    return [
      { id: 'anno', header: 'missione.form.anno', value: (d) => d.anno, align: 'center' },
      { id: 'numero', header: 'missione.form.numero', value: (d) => d.numero, align: 'right' },
      { id: 'dataInserimento', header: 'missione.form.data', value: (d) => d.dataInserimento, tipo: 'data', align: 'center' },
      ...(this.mostraUtente()
        ? [
            { id: 'uid', header: 'main.userid', value: (d: T) => d.uid },
            { id: 'uoRich', header: 'missione.form.uo', value: (d: T) => d.uoRich },
          ]
        : []),
      {
        id: 'stato',
        header: 'missione.form.stato',
        value: (d) => this.descrizioneStato(d),
        tipo: 'stato',
        stato: (d) => aspettoStatoDocumento(d),
        align: 'center',
      },
      { id: 'destinazione', header: 'missione.form.destinazione', value: (d) => d.destinazione },
      { id: 'oggetto', header: 'missione.form.oggetto', value: (d) => d.oggetto },
    ];
  }

  /** Colonne finali: inizio e fine della missione. */
  protected colonneDate(): ColonnaMissione<T>[] {
    const p = this.testi.prefisso;
    return [
      { id: 'dataInizio', header: `${p}.form.data-inizio`, value: (d) => d.dataInizioMissione, tipo: 'dataOra', align: 'center' },
      { id: 'dataFine', header: `${p}.form.data-fine`, value: (d) => d.dataFineMissione, tipo: 'dataOra', align: 'center' },
    ];
  }

  stampa(d: T): void {
    this.service.stampa(this.testi.tipo, d.id).subscribe({
      error: () => this.ui.error(`Errore durante il processo di stampa ${this.testi.erroreStampa}`),
    });
  }

  /**
   * Esporta i risultati in Excel: colonne comuni (anno, numero, nominativo e UO, stato, destinazione, oggetto),
   * poi quelle proprie dell'elenco (colonneFinali).
   */
  protected esportaRisultati(colonneFinali: (t: (chiave: string) => string, data: (v: unknown) => unknown) => ColonnaExcel<T>[]): void {
    const righe = this.risultati();
    if (!righe?.length) return;
    const t = (k: string) => this.translateService.instant(k) as string;
    const data = (v: unknown) => this.excelService.toDate(v);
    const conUtente = this.mostraUtente();
    const testi = this.testi;
    this.session.setRootValue('salvataggio', true);
    Promise.resolve(this.excelService.nominativi(conUtente ? righe.map((d) => d.uid ?? '') : [], this.scelta()?.persone ?? []))
      .then((nominativi) => {
        const colonne: ColonnaExcel<T>[] = [
          { header: t('missione.form.anno'), value: (d) => d.anno },
          { header: t('missione.form.numero'), value: (d) => d.numero },
          ...(conUtente
            ? [
                { header: 'Cognome Nome', value: (d: T) => nominativi[d.uid ?? ''] || d.uid, maxWidth: 35 },
                { header: t('missione.form.uo'), value: (d: T) => d.uoRich, align: 'center' as const },
              ]
            : []),
          {
            header: t('missione.form.stato'),
            value: (d) => this.descrizioneStato(d),
            align: 'center',
            tono: (d) => aspettoStatoDocumento(d).tono,
          },
          { header: t('missione.form.destinazione'), value: (d) => d.destinazione, maxWidth: 35 },
          { header: t('missione.form.oggetto'), value: (d) => d.oggetto, maxWidth: 60 },
          ...colonneFinali(t, data),
        ];
        const oggi = new Date();
        return this.excelService.export(`${testi.file}_${this.datePipe.transform(oggi, 'yyyyMMdd')}`, testi.foglio, colonne, righe, {
          title: testi.titolo,
          subtitle: `Estratto il ${this.datePipe.transform(oggi, 'dd/MM/yyyy HH:mm')} - ${righe.length} ${righe.length === 1 ? testi.singolare : testi.plurale}`,
        });
      })
      .catch((err) => this.erroreExcel(err, testi.erroreExcel))
      .finally(() => this.session.setRootValue('salvataggio', false));
  }
}
