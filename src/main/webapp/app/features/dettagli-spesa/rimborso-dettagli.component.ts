import { SelectTipoSpesaComponent } from '../../shared/select-ricerca/select-tipo-spesa.component';
import { tornaIndietro } from '../../core/elenchi/stato-elenco.service';
import { ChangeDetectionStrategy, Component, computed, inject, Injector, OnInit, signal } from '@angular/core';
import { disabled, FormField, maxLength } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';

import { itDateProviders } from '../../core/date/it-date-adapter';
import { AccountUtente, RimborsoKm, TipoPasto, TipoSpesa } from '../../core/modelli/modelli';
import { ProxyService } from '../../core/proxy/proxy.service';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { UiService } from '../../core/ui/ui.service';
import { AllegatiOrdineComponent } from '../../shared/allegati-ordine/allegati-ordine.component';
import { InfoAccountComponent } from '../../shared/info-account/info-account.component';
import { creaEditorDettaglio, dettaglioDaForm, dettaglioForm, EditorDettaglio, RegoleDettaglio } from './editor-dettaglio';
import {
  aServer,
  centesimi,
  daServer,
  dataTestata,
  DettaglioSpesa,
  DettagliSpesaService,
  euro,
  ImpegnoRimborso,
  MissioneDettagli,
  tiCdTiSpesa,
  totale,
} from './dettagli-spesa.service';

/**
 * Rimborso non modificabile: come per l'ordine, i dettagli di spesa si aggiungono, modificano ed eliminano solo con
 * il rimborso in stato "Inserito". Confermato (anche con la firma ancora aperta), definitivo o annullato: sola lettura.
 */
export function rimborsoDisabilitato(r: MissioneDettagli | null): boolean {
  // finche' il documento non e' caricato (o se non si riesce a leggerlo) non si puo' modificare nulla
  return !r || r.stato !== 'INS' || r.statoFlusso === 'APP';
}

/** Flag del tipo di spesa scelto per la nuova riga. */
interface FlagTipo {
  pasto?: boolean;
  rimborso?: boolean;
  giustificativo?: boolean;
  trasporto?: boolean;
  alloggio?: boolean;
  ammissibileRimborso?: boolean;
}

/** Etichetta del tipo di pasto. */
export function etichettaPasto(t: TipoPasto): string {
  return `${t.cd_ti_pasto}  -  Limite di Spesa: €   ${t.limite_max_pasto ?? ''}`;
}

/** Messaggi delle spunte, come cambioSpesaAnticipata / cambioSpesaTracciata. */
const MSG_ANTICIPATA =
  "Questa opzione selezionata indica che la spesa è stata sostenuta direttamente dall'Ente(tramite agenzia viaggi o altro), quindi non riguarda anticipi ricevuti per la missione. Per questo la spesa non verrà conteggiata nella missione.";
const MSG_TRACCIATA =
  'Questa opzione selezionata indica che la spesa è stata sostenuta con strumenti di pagamento tracciabili (carta di credito, bonifico, ecc.).';

/** Campi di sola interfaccia da non inviare al backend. */
const CAMPI_UI = ['rimborsoKm', 'editing', 'viewAttachment', 'attachments', 'attachmentsExists', 'isFireSearchAttachments'];

function perServer(d: DettaglioSpesa): DettaglioSpesa {
  const c: DettaglioSpesa = { ...d };
  for (const k of CAMPI_UI) delete c[k];
  return c;
}

/**
 * Dettagli delle spese del rimborso di missione
 * (rotta '#/rimborso-missione/rimborso-missione-dettagli/:idRimborsoMissione/:validazione?/:inizioMissione/:fineMissione').
 */
@Component({
  selector: 'app-rimborso-dettagli',
  imports: [SelectTipoSpesaComponent, MatIconModule,
    FormField,
    MatButtonModule,
    MatCheckboxModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
    TranslatePipe,
    InfoAccountComponent,
    AllegatiOrdineComponent,
  ],
  providers: [itDateProviders],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../../shared/elenco/sezione.scss', './dettagli-spesa.scss'],
  templateUrl: './rimborso-dettagli.component.html',
})
export class RimborsoDettagliComponent implements OnInit {
  private readonly service = inject(DettagliSpesaService);
  private readonly proxy = inject(ProxyService);
  private readonly session = inject(SessioneAppService);
  private readonly ui = inject(UiService);
  private readonly injector = inject(Injector);

  readonly euro = euro;
  readonly etichettaPasto = etichettaPasto;
  readonly daServer = daServer;
  private readonly params = this.session.routeParams();
  readonly validazione = this.params['validazione'];
  readonly idRimborsoMissione = this.params['idRimborsoMissione'] ?? '';
  /** Limiti del calendario (start-date / end-date di cnr-widget-date). */
  readonly inizioMissione = dataParametro(this.params['inizioMissione']);
  readonly fineMissione = dataParametro(this.params['fineMissione']);
  readonly account = signal<AccountUtente | undefined>(this.session.storageGet<AccountUtente>('accountWork'));

  readonly rimborsoMissione = signal<MissioneDettagli | null>(null);
  readonly disabilita = computed(() => rimborsoDisabilitato(this.rimborsoMissione()));
  readonly dettagli = signal<DettaglioSpesa[]>([]);
  readonly impegni = signal<ImpegnoRimborso[]>([]);
  readonly tipiSpesa = signal<TipoSpesa[]>([]);
  readonly tipiPasto = signal<TipoPasto[]>([]);
  readonly rimborsoKm = signal<RimborsoKm | null>(null);
  /** Righe in modifica, per id del dettaglio: bozza e form propri. La riga originale resta intatta fino al salvataggio. */
  readonly editori = signal<Record<number, EditorDettaglio>>({});
  /** Riga nuova in inserimento. */
  readonly nuova = signal<EditorDettaglio | null>(null);
  /** Valori della riga nuova (null se non c'e'). */
  private readonly valoriNuova = computed(() => this.nuova()?.bozza() ?? null);
  /** Data della nuova spesa come oggetto Date stabile per il datepicker (evita di ricrearla a ogni controllo). */
  readonly dataNuova = signal<Date | null>(null);
  readonly flagNuova = signal<FlagTipo>({});
  readonly allegatiAperti = signal<ReadonlySet<number>>(new Set());

  readonly correnti = computed(() =>
    this.dettagli().map((d) => {
      const e = d.id != null ? this.editori()[d.id] : undefined;
      return e ? dettaglioDaForm(e.bozza()) : d;
    }),
  );
  readonly totale = computed(() => totale(this.correnti(), this.valoriNuova()));
  readonly totaleNonAnticipati = computed(() => totale(this.correnti(), this.valoriNuova(), (d) => d.flSpesaAnticipata === 'N'));

  /**
   * Regole dei campi scritti a mano. Riga in modifica: in validazione ('S') descrizione e importo si leggono soltanto;
   * l'importo dell'indennita' km e' calcolato dai km e non si scrive. Km al massimo 20 caratteri, localita' 200.
   */
  private readonly regoleRiga: RegoleDettaglio = (f, bozza) => {
    disabled(f.dsSpesa, () => this.validazione === 'S');
    disabled(f.importoEuro, () => !!bozza().rimborso || this.validazione === 'S');
    maxLength(f.kmPercorsi, 20);
    maxLength(f.localitaSpostamento, 200);
  };
  /** Riga nuova: l'importo e' bloccato quando il tipo di spesa scelto e' l'indennita' km. */
  private readonly regoleNuova: RegoleDettaglio = (f) => {
    disabled(f.importoEuro, () => !!this.flagNuova().rimborso);
    maxLength(f.kmPercorsi, 20);
    maxLength(f.localitaSpostamento, 200);
  };
  readonly titoloParams = computed(() => {
    const r = this.rimborsoMissione();
    return {
      numeroRimborsoMissione: r?.numero ?? '',
      destinazioneRimborsoMissione: r?.destinazione ?? '',
      dataRimborsoMissione: dataTestata(r?.dataInserimento),
    };
  });

  ngOnInit(): void {
    this.service.impegni(this.idRimborsoMissione).subscribe({ next: (i) => this.impegni.set(i), error: () => this.impegni.set([]) });
    this.service.missione('rimborsoMissione', this.idRimborsoMissione).subscribe((r) => {
      this.rimborsoMissione.set(r);
      if (r) {
        this.service.dettagli('rimborsoMissione', this.idRimborsoMissione).subscribe((d) => this.dettagli.set(d));
      }
    });
  }

  // ------------------------------------------------------------------ nuova riga

  aggiungiDettaglioSpesa(): void {
    this.dataNuova.set(null);
    this.nuova.set(
      creaEditorDettaglio(
        this.caricaImpegnoSingolo({ flSpesaAnticipata: 'N', flSpesaTracciata: 'N', cdDivisa: 'EURO', cambio: 1 }),
        this.injector,
        this.regoleNuova,
      ),
    );
    this.tipiPasto.set([]);
    this.rimborsoKm.set(null);
    this.flagNuova.set({});
  }

  undoAddDettaglioSpesa(): void {
    this.nuova.set(null);
    this.resetPastoState();
  }

  aggiornaNuova(campo: keyof DettaglioSpesa, valore: unknown): void {
    this.nuova()?.bozza.update((n) => ({ ...n, [campo]: valore }));
  }

  /** Evento 'cambioData' del calendario: tipi di spesa validi alla data scelta. */
  onChangeDataNuova(data: Date | null): void {
    this.dataNuova.set(data);
    this.aggiornaNuova('dataSpesa', aServer(data));
    if (data) {
      this.recuperoTipiSpesa(data);
    }
  }

  onChangeTipoSpesa(cd: string): void {
    const editor = this.nuova();
    const n = editor?.bozza();
    const t = this.tipiSpesa().find((x) => x.cd_ti_spesa === cd);
    if (!editor || !n || !t) return;
    const eraIndennitaKm = this.flagNuova().rimborso;
    const d: DettaglioSpesa = { ...n, cdTiSpesa: cd, dsTiSpesa: t.ds_ti_spesa, giustificativo: t.fl_giustificativo_richiesto === true ? 'S' : 'N' };
    this.flagNuova.set({
      giustificativo: t.fl_giustificativo_richiesto,
      pasto: t.fl_pasto,
      rimborso: t.fl_rimborso_km,
      trasporto: t.fl_trasporto,
      alloggio: t.fl_alloggio,
      ammissibileRimborso: t.fl_ammissibile_con_rimborso,
    });
    // i campi dell'indennita' km valgono solo per quella spesa: cambiando spesa si azzerano
    if (t.fl_rimborso_km) {
      d.flSpesaAnticipata = d.flSpesaTracciata = 'N';
    } else {
      if (eraIndennitaKm) d.importoEuro = null;
      d.kmPercorsi = d.localitaSpostamento = null;
    }
    d.tiCdTiSpesa = tiCdTiSpesa(t);
    const data = daServer(d.dataSpesa);
    if (t.fl_pasto && d.dataSpesa) {
      this.caricaTipiPasto(d.dataSpesa);
    } else {
      this.tipiPasto.set([]);
      d.cdTiPasto = null;
    }
    if (t.fl_rimborso_km) {
      this.proxy.getRimborsoKm('P', aServer(data) ?? undefined, 1).then((r) =>
        this.rimborsoKm.set(r?.data?.elements?.[0] ?? null),
      );
    }
    editor.bozza.set(dettaglioForm(d));
  }

  /** Km della riga nuova (evento 'input'): importo ricalcolato con l'indennita' km. */
  onChangeKmNuova(km: string): void {
    const ind = this.rimborsoKm()?.indennita_chilometrica;
    if (km && ind) {
      this.aggiornaNuova('importoEuro', centesimi(Number(km) * ind));
    }
  }

  insertDettaglioSpesa(): void {
    const editor = this.nuova();
    if (!editor) return;
    const n = dettaglioDaForm(editor.bozza());
    this.session.setRootValue('salvataggio', true);
    this.service.crea('rimborsoMissione', { ...perServer(n), rimborsoMissione: this.rimborsoMissione() }).subscribe({
      next: (data) => {
        this.session.setRootValue('salvataggio', false);
        if (data) {
          this.dettagli.update((l) => [...l, { ...data, importo: centesimi(Number(data.importoEuro) || 0) }]);
        }
        this.undoAddDettaglioSpesa();
      },
      error: () => this.session.setRootValue('salvataggio', false),
    });
  }

  // ------------------------------------------------------------------ modifica

  /** Form della riga, se e' in modifica. */
  editore(d: DettaglioSpesa): EditorDettaglio | undefined {
    return d.id != null ? this.editori()[d.id] : undefined;
  }

  aggiorna(d: DettaglioSpesa, campo: keyof DettaglioSpesa, valore: unknown): void {
    this.editore(d)?.bozza.update((b) => ({ ...b, [campo]: valore }));
  }

  editDettaglioSpesa(d: DettaglioSpesa): void {
    if (d.id == null) return;
    this.editori.update((m) => ({ ...m, [d.id!]: creaEditorDettaglio(d, this.injector, this.regoleRiga) }));
    this.reloadFromTipoSpesa(d.id);
  }

  /** "Annulla": la bozza viene scartata. */
  undoDettaglioSpesa(d: DettaglioSpesa): void {
    this.editori.update((b) => {
      const n = { ...b };
      delete n[d.id!];
      return n;
    });
  }

  /** Km di una riga in modifica (evento 'input'): importo ricalcolato con l'indennita' alla data della spesa. */
  onChangeKm(d: DettaglioSpesa, km: string): void {
    if (!km) return;
    const data = this.editore(d)?.bozza().dataSpesa ?? undefined;
    this.proxy.getRimborsoKm('P', data ?? undefined, 1).then((r) => {
      const ind = r?.data?.elements?.[0]?.indennita_chilometrica;
      if (ind !== undefined && r?.data?.elements?.length) {
        const importo = centesimi(Number(km) * ind);
        this.aggiorna(d, 'importo', importo);
        this.aggiorna(d, 'importoEuro', importo);
      }
    },
    );
  }

  modifyDettaglioSpesa(d: DettaglioSpesa): void {
    const editor = this.editore(d);
    if (!editor) return;
    const b = dettaglioDaForm(editor.bozza());
    this.session.setRootValue('salvataggio', true);
    this.service.modifica('rimborsoMissione', perServer(b)).subscribe({
      next: (data) => {
        this.session.setRootValue('salvataggio', false);
        this.dettagli.update((l) => l.map((x) => (x.id === d.id ? { ...b, dataSpesa: data?.dataSpesa ?? b.dataSpesa } : x)));
        this.undoDettaglioSpesa(d);
      },
      error: () => this.session.setRootValue('salvataggio', false),
    });
  }

  confirmDeleteDettaglioSpesa(d: DettaglioSpesa): void {
    this.ui.confirmCRUD(`Confermi l'eliminazione del dettaglio spesa: ${d.dsTiSpesa} del ${d.dataSpesa ?? ''}?`, () => {
      this.session.setRootValue('salvataggio', true);
      this.service.elimina('rimborsoMissione', d.id!).subscribe({
        next: () => {
          this.session.setRootValue('salvataggio', false);
          this.dettagli.update((l) => l.filter((x) => x !== d));
          this.resetPastoState();
        },
        error: () => this.session.setRootValue('salvataggio', false),
      });
    },
    );
  }

  // ------------------------------------------------------------------ spunte e allegati

  cambioSpesaAnticipata(valore: string): void {
    if (valore === 'S') this.ui.message(MSG_ANTICIPATA);
  }

  cambioSpesaTracciata(valore: string): void {
    if (valore === 'S') this.ui.message(MSG_TRACCIATA);
  }

  spuntaNuova(campo: 'flSpesaAnticipata' | 'flSpesaTracciata', checked: boolean): void {
    const v = checked ? 'S' : 'N';
    this.aggiornaNuova(campo, v);
    if (campo === 'flSpesaAnticipata') this.cambioSpesaAnticipata(v);
    else this.cambioSpesaTracciata(v);
  }

  spunta(d: DettaglioSpesa, campo: 'flSpesaAnticipata' | 'flSpesaTracciata', checked: boolean): void {
    const v = checked ? 'S' : 'N';
    this.aggiorna(d, campo, v);
    if (campo === 'flSpesaAnticipata') this.cambioSpesaAnticipata(v);
    else this.cambioSpesaTracciata(v);
  }

  allegatiVisibili(d: DettaglioSpesa): boolean {
    return d.id != null && this.allegatiAperti().has(d.id);
  }

  /** viewAttachments / deselect */
  toggleAllegati(d: DettaglioSpesa): void {
    if (d.id == null) return;
    this.allegatiAperti.update((s) => {
      const n = new Set(s);
      if (n.has(d.id!)) n.delete(d.id!);
      else n.add(d.id!);
      return n;
    });
  }

  previousPage(): void {
    tornaIndietro();
  }

  // ------------------------------------------------------------------ dati di SIGLA

  private caricaImpegnoSingolo(d: DettaglioSpesa): DettaglioSpesa {
    const impegni = this.impegni();
    if (impegni.length === 1) {
      const i = impegni[0];
      return {
        ...d,
        esercizioOriginaleObbligazione: i.esercizioOriginaleObbligazione,
        idRimborsoImpegni: i.id,
        pgObbligazione: i.pgObbligazione,
        voce: i.voce,
        dsVoce: i.dsVoce,
      };
    }
    return d;
  }

  private resetPastoState(): void {
    this.flagNuova.update((f) => ({ ...f, pasto: false }));
    this.tipiPasto.set([]);
    this.nuova()?.bozza.update((n) => ({ ...n, cdTiPasto: null }));
  }

  private recuperoTipiSpesa(data: Date): void {
    const r = this.rimborsoMissione();
    this.tipiSpesa.set([]);
    if (!r) return;
    this.proxy.getTipiSpesa(r.inquadramento, aServer(data) ?? undefined, r.nazione, r.trattamento).then((result) => {
      if (result && result.data) this.tipiSpesa.set(result.data.elements ?? []);
    },
    );
  }

  private caricaTipiPasto(dataServer: string): void {
    const r = this.rimborsoMissione();
    if (!r) return;
    this.proxy.getTipiPasto(r.inquadramento, dataServer, r.nazione).then((result) =>
      this.tipiPasto.set(result && result.data ? result.data.elements ?? [] : []),
    );
  }

  /** reloadFromTipoSpesa: flag della riga in modifica, tipi di pasto e indennita' km alla data della spesa. */
  private reloadFromTipoSpesa(id: number): void {
    const editor = this.editori()[id];
    const d = editor?.bozza();
    const r = this.rimborsoMissione();
    if (!d?.cdTiSpesa || !r) return;
    this.tipiSpesa.set([]);
    this.proxy.getTipiSpesa(r.inquadramento, d.dataSpesa ?? undefined, r.nazione, r.trattamento).then((result) => {
      if (!result || !result.data) return;
      const tipi = result.data.elements ?? [];
      this.tipiSpesa.set(tipi);
      const t = tipi.find((x) => x.cd_ti_spesa === d.cdTiSpesa);
      if (!t) return;
      editor.bozza.update((b) => ({
        ...b,
        giustificativo: t.fl_giustificativo_richiesto,
        pasto: t.fl_pasto,
        rimborso: t.fl_rimborso_km,
        trasporto: t.fl_trasporto,
        alloggio: t.fl_alloggio,
        ammissibileRimborso: t.fl_ammissibile_con_rimborso,
      }));
      if (t.fl_pasto && d.dataSpesa) {
        this.caricaTipiPasto(d.dataSpesa);
      }
    },
    );
  }
}

/** Data del percorso (data/ora ISO della missione) per i limiti del calendario. */
function dataParametro(v: string | undefined): Date | null {
  if (!v || v === 'null' || v === 'undefined') return null;
  const d = new Date(v);
  if (isNaN(d.getTime())) return null;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
