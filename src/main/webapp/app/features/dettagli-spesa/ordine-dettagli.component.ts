import { SelectTipoSpesaComponent } from '../../shared/select-ricerca/select-tipo-spesa.component';
import { tornaIndietro } from '../../core/elenchi/stato-elenco.service';
import { ChangeDetectionStrategy, Component, computed, inject, Injector, OnInit, signal } from '@angular/core';
import { disabled, FormField } from '@angular/forms/signals';
import { TooltipDirective } from '../../shared/tooltip/tooltip.directive';
import { TranslatePipe } from '@ngx-translate/core';

import { AccountUtente, TipoSpesa } from '../../core/modelli/modelli';
import { ProxyService } from '../../core/proxy/proxy.service';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { UiService } from '../../core/ui/ui.service';
import { InfoAccountComponent } from '../../shared/info-account/info-account.component';
import { creaEditorDettaglio, dettaglioDaForm, dettaglioForm, EditorDettaglio, RegoleDettaglio } from './editor-dettaglio';
import { aServer, centesimi, dataTestata, DettaglioSpesa, DettagliSpesaService, euro, MissioneDettagli, tiCdTiSpesa, totale } from './dettagli-spesa.service';
import { IconaComponent } from '../../shared/icona/icona.component';
import { CAMPI } from '../../shared/campo';
import { TracciaModificheDirective } from '../../shared/form/traccia-modifiche.directive';
import { ModificheService } from '../../core/routing/modifiche-non-salvate';

/**
 * Ordine non modificabile: le spese presunte si possono aggiungere, modificare ed eliminare solo con l'ordine
 * in stato "Inserito". Inviato in firma, confermato o definitivo: dettagli in sola lettura.
 */
export function ordineDisabilitato(o: MissioneDettagli | null): boolean {
  // finche' il documento non e' caricato (o se non si riesce a leggerlo) non si puo' modificare nulla
  return !o || o.stato !== 'INS' || o.statoFlusso === 'APP';
}

/** Aggiorna il dettaglio con i dati del tipo di spesa scelto (onChangeTipoSpesa dell'ordine). */
export function applicaTipoSpesaOrdine(d: DettaglioSpesa, tipi: TipoSpesa[], cd: string | undefined): DettaglioSpesa {
  const t = cd ? tipi.find((x) => x.cd_ti_spesa === cd) : undefined;
  if (!t) {
    return d;
  }
  return {
    ...d,
    dsTiSpesa: t.ds_ti_spesa,
    giustificativo: t.fl_giustificativo_richiesto ? 'S' : 'N',
    pasto: t.fl_pasto,
    rimborso: t.fl_rimborso_km,
    trasporto: t.fl_trasporto,
    alloggio: t.fl_alloggio,
    ammissibileOrdine: t.fl_ammissibile_con_rimborso,
    tiCdTiSpesa: tiCdTiSpesa(t),
    cdTiSpesa: t.cd_ti_spesa,
  };
}

/**
 * Dettagli delle spese presunte dell'ordine di missione
 * (rotta '#/ordine-missione/ordine-missione-dettagli/:idOrdineMissione/:validazione?/:inizioMissione/:fineMissione').
 */
@Component({
  selector: 'app-ordine-dettagli',
  imports: [IconaComponent, SelectTipoSpesaComponent, FormField, ...CAMPI, TracciaModificheDirective, TooltipDirective, TranslatePipe, InfoAccountComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../../shared/elenco/sezione.scss', './dettagli-spesa.scss'],
  templateUrl: './ordine-dettagli.component.html',
})
export class OrdineDettagliComponent implements OnInit {
  private readonly service = inject(DettagliSpesaService);
  private readonly proxy = inject(ProxyService);
  private readonly session = inject(SessioneAppService);
  private readonly ui = inject(UiService);
  private readonly modifiche = inject(ModificheService);
  private readonly injector = inject(Injector);

  readonly euro = euro;
  private readonly params = this.session.routeParams();
  readonly validazione = this.params['validazione'];
  readonly idOrdineMissione = this.params['idOrdineMissione'] ?? '';
  readonly account = signal<AccountUtente | undefined>(this.session.storageGet<AccountUtente>('accountWork'));

  readonly ordine = signal<MissioneDettagli | null>(null);
  readonly disabilita = computed(() => ordineDisabilitato(this.ordine()));
  readonly dettagli = signal<DettaglioSpesa[]>([]);
  readonly tipiSpesa = signal<TipoSpesa[]>([]);
  /** Righe in modifica, per id del dettaglio: ciascuna con la sua bozza e il suo form. La riga originale resta intatta. */
  readonly editori = signal<Record<number, EditorDettaglio>>({});
  /** Riga nuova in inserimento. */
  readonly nuova = signal<EditorDettaglio | null>(null);

  /** Descrizione e importo: in validazione ('S') si possono solo leggere. */
  private readonly regole: RegoleDettaglio = (f) => {
    disabled(f.dsSpesa, () => this.validazione === 'S');
    disabled(f.importoEuro, () => this.validazione === 'S');
  };

  /** Con la modifica sul posto il totale considera anche le righe in modifica. */
  readonly correnti = computed(() =>
    this.dettagli().map((d) => {
      const e = d.id != null ? this.editori()[d.id] : undefined;
      return e ? dettaglioDaForm(e.bozza()) : d;
    }),
  );
  readonly totale = computed(() => {
    const n = this.nuova();
    return totale(this.correnti(), n ? n.bozza() : null);
  });
  readonly titoloParams = computed(() => {
    const o = this.ordine();
    return {
      numeroOrdineMissione: o?.numero ?? '',
      destinazioneOrdineMissione: o?.destinazione ?? '',
      dataOrdineMissione: dataTestata(o?.dataInserimento),
    };
  });

  ngOnInit(): void {
    this.service.missione('ordineMissione', this.idOrdineMissione).subscribe((o) => {
      this.ordine.set(o);
      if (o) {
        this.service.dettagli('ordineMissione', this.idOrdineMissione).subscribe((d) => this.dettagli.set(d));
      }
    });
  }

  /** Form della riga, se e' in modifica. */
  editore(d: DettaglioSpesa): EditorDettaglio | undefined {
    return d.id != null ? this.editori()[d.id] : undefined;
  }

  aggiungiDettaglioSpesa(): void {
    this.nuova.set(this.crea({ cdDivisa: 'EURO', cambio: 1, dataSpesa: aServer(new Date()) }));
    this.recuperoTipiSpesa();
  }

  undoAddDettaglioSpesa(): void {
    this.nuova.set(null);
  }

  editDettaglioSpesa(d: DettaglioSpesa): void {
    if (d.id == null) return;
    this.editori.update((m) => ({ ...m, [d.id!]: this.crea(d) }));
    this.recuperoTipiSpesa(d.cdTiSpesa, d.id);
  }

  /** "Annulla": la bozza viene scartata. */
  undoDettaglioSpesa(d: DettaglioSpesa): void {
    this.editori.update((m) => {
      const n = { ...m };
      delete n[d.id!];
      return n;
    });
  }

  onChangeTipoSpesa(d: DettaglioSpesa | null, cd: string): void {
    const e = d && d.id != null ? this.editori()[d.id] : this.nuova();
    e?.bozza.update((b) => dettaglioForm(applicaTipoSpesaOrdine({ ...b, cdTiSpesa: cd }, this.tipiSpesa(), cd)));
  }

  insertDettaglioSpesa(): void {
    const editor = this.nuova();
    if (!editor) return;
    const nuova = dettaglioDaForm(editor.bozza());
    this.session.setRootValue('salvataggio', true);
    this.service.crea('ordineMissione', { ...nuova, ordineMissione: this.ordine() }).subscribe({
      next: (data) => {
        this.session.setRootValue('salvataggio', false);
        this.modifiche.salvate();
        if (data) {
          this.dettagli.update((l) => [...l, { ...data, importo: centesimi(Number(data.importoEuro) || 0) }]);
        }
        this.undoAddDettaglioSpesa();
      },
      error: () => {
        this.session.setRootValue('salvataggio', false);
        this.ui.error('Errore durante la creazione del dettaglio spesa.');
      },
    });
  }

  modifyDettaglioSpesa(d: DettaglioSpesa): void {
    const editor = this.editore(d);
    if (!editor) return;
    const bozza = dettaglioDaForm(editor.bozza());
    this.session.setRootValue('salvataggio', true);
    this.service.modifica('ordineMissione', { ...bozza, ordineMissione: { id: this.ordine()?.id } }).subscribe({
      next: (data) => {
        this.session.setRootValue('salvataggio', false);
        this.modifiche.salvate();
        this.dettagli.update((l) => l.map((x) => (x.id === d.id ? { ...bozza, dataSpesa: data?.dataSpesa ?? bozza.dataSpesa } : x)));
        this.undoDettaglioSpesa(d);
        this.ui.ok_message('Dettaglio spesa modificato con successo.');
      },
      error: () => {
        this.session.setRootValue('salvataggio', false);
        this.ui.error('Errore durante la modifica del dettaglio spesa.');
      },
    });
  }

  confirmDeleteDettaglioSpesa(d: DettaglioSpesa): void {
    this.ui.confirmCRUD(`Confermi l'eliminazione del dettaglio spesa presunta: ${d.dsTiSpesa}?`, () => {
      this.session.setRootValue('salvataggio', true);
      this.service.elimina('ordineMissione', d.id!).subscribe({
        next: () => {
          this.session.setRootValue('salvataggio', false);
          this.modifiche.salvate();
          this.dettagli.update((l) => l.filter((x) => x !== d));
          this.ui.ok_message('Dettaglio spesa eliminato con successo.');
        },
        error: () => {
          this.session.setRootValue('salvataggio', false);
          this.ui.error("Errore durante l'eliminazione del dettaglio spesa.");
        },
      });
    },
    );
  }

  /** "Chiudi": il totale delle spese presunte non puo' superare l'importo presunto dell'ordine. */
  previousPage(): void {
    const totaleSpese = this.totale();
    const presunto = this.ordine()?.importoPresunto;
    const presuntoNumerico = presunto !== null && presunto !== undefined ? parseFloat(String(presunto)) : 0;
    if (presuntoNumerico !== 0 && !isNaN(totaleSpese) && !isNaN(presuntoNumerico) && totaleSpese > presuntoNumerico) {
      this.ui.error(`Il totale delle spese (${euro(totaleSpese)}) non può superare l'importo presunto (${euro(presuntoNumerico)}).`);
      return;
    }
    tornaIndietro();
  }

  private crea(d: DettaglioSpesa): EditorDettaglio {
    return creaEditorDettaglio(d, this.injector, this.regole);
  }

  /** recuperoTipiSpesa: tipi di spesa per nazione e trattamento dell'ordine; poi riapplica quello della riga. */
  private recuperoTipiSpesa(cdDaSelezionare?: string, idRiga?: number): void {
    this.tipiSpesa.set([]);
    const o = this.ordine();
    if (!o || !o.nazione || !o.trattamento) {
      return;
    }
    this.proxy.getTipiSpesa(undefined, undefined, o.nazione, o.trattamento).then(
      (result) => {
        this.tipiSpesa.set(result?.data?.elements ?? []);
        if (cdDaSelezionare && idRiga != null) {
          this.onChangeTipoSpesa({ id: idRiga }, cdDaSelezionare);
        }
      },
      () => this.ui.error('Errore nel caricamento dei tipi di spesa.'),
    );
  }
}
