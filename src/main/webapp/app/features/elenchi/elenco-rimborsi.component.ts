import { DatePipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from "@angular/core";
import { FormField, FormRoot, form } from "@angular/forms/signals";
import { TranslatePipe, TranslateService } from "@ngx-translate/core";
import { Observable } from "rxjs";
import {
  aspettoStatoDocumento,
  statoRespinto,
} from "../../shared/stato-documento/stato-documento";

import { ColonnaExcel } from "../../core/excel/excel-export.service";
import {
  ColonnaMissione,
  TabellaMissioniComponent,
} from "../../shared/elenco/tabella-missioni.component";
import { InfoAccountComponent } from "../../shared/info-account/info-account.component";
import { UtenteLavoroComponent } from "../../shared/utente-lavoro/utente-lavoro.component";
import { DescrizioneFiltro, ElencoBase } from "./elenco-base";
import {
  dataFiltro,
  ElenchiService,
  FILTRO_STATI,
  FiltroStato,
  RimborsoMissione,
} from "./elenchi.service";
import { IconaComponent } from "../../shared/icona/icona.component";
import { FiltriAttiviComponent } from "./filtri-attivi.component";
import { SpuntaComponent } from '../../shared/spunta/spunta.component';
import { CAMPI } from '../../shared/campo';

interface FiltriRimborsi {
  anno: number | null;
  daNumero: number | null;
  aNumero: number | null;
  daData: Date | null;
  aData: Date | null;
  daDataMissione: Date | null;
  aDataMissione: Date | null;
  annoOrdine: number | null;
  daNumeroOrdine: number | null;
  aNumeroOrdine: number | null;
  statoFlusso: FiltroStato | null;
  annullati: boolean;
  cup: string;
}

function filtriRimborsiIniziali(): FiltriRimborsi {
  return {
    anno: null,
    daNumero: null,
    aNumero: null,
    daData: null,
    aData: null,
    daDataMissione: null,
    aDataMissione: null,
    annoOrdine: null,
    daNumeroOrdine: null,
    aNumeroOrdine: null,
    statoFlusso: "T",
    annullati: false,
    cup: "",
  };
}

/**
 * Elenco dei rimborsi di missione (rotta '#/elenco-rimborsi-missione').
 */
@Component({
  selector: "app-elenco-rimborsi",
  imports: [
    IconaComponent,
    FormField,
    FormRoot,
    SpuntaComponent,
    ...CAMPI,
    TranslatePipe,
    InfoAccountComponent,
    TabellaMissioniComponent,
    FiltriAttiviComponent,
    UtenteLavoroComponent,
  ],
  providers: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: "./elenco-rimborsi.component.html",
  styleUrls: ["../../shared/elenco/sezione.scss", "./elenchi.scss"],
})
export class ElencoRimborsiComponent extends ElencoBase<
  RimborsoMissione,
  FiltriRimborsi
> {
  private readonly service = inject(ElenchiService);
  private readonly translate = inject(TranslateService);

  /** Stato della riga; per un documento respinto lo stato del respingimento (es. "Respinto da Uo Spesa"). */
  private descrizioneStato(d: RimborsoMissione): string | undefined {
    const respinto = statoRespinto(d);
    return respinto
      ? (this.translate.instant(respinto) as string)
      : d.decodeStato;
  }
  private readonly datePipe = inject(DatePipe);

  readonly filtroStati = FILTRO_STATI;

  protected readonly descrizioneFiltri: DescrizioneFiltro<FiltriRimborsi>[] = [
    { campo: "anno", etichetta: "elenco-rimborsi-missione.filter.anno" },
    { campo: "statoFlusso", etichetta: "elenco-ordini-missione.filter.stati" },
    { campo: "daNumero", etichetta: "elenco-rimborsi-missione.filter.da-numero", avanzato: true },
    { campo: "aNumero", etichetta: "elenco-rimborsi-missione.filter.a-numero", avanzato: true },
    { campo: "cup", etichetta: "missione.form.cup", avanzato: true },
    { campo: "daData", etichetta: "elenco-ordini-missione.filter.da-data", avanzato: true },
    { campo: "aData", etichetta: "elenco-ordini-missione.filter.a-data", avanzato: true },
    { campo: "daDataMissione", etichetta: "elenco-ordini-missione.filter.da-data-missione", avanzato: true },
    { campo: "aDataMissione", etichetta: "elenco-ordini-missione.filter.a-data-missione", avanzato: true },
    { campo: "annoOrdine", etichetta: "elenco-rimborsi-missione.filter.anno-ordine", avanzato: true },
    { campo: "daNumeroOrdine", etichetta: "elenco-rimborsi-missione.filter.da-numero-ordine", avanzato: true },
    { campo: "aNumeroOrdine", etichetta: "elenco-rimborsi-missione.filter.a-numero-ordine", avanzato: true },
    { campo: "annullati", etichetta: "elenco-ordini-missione.filter.annullati", avanzato: true },
  ];

  /** Stato come nella select; "Tutti" non e' un filtro. */
  protected override testoFiltro(
    campo: keyof FiltriRimborsi & string,
    valore: unknown,
    filtri: FiltriRimborsi,
  ): string | null {
    if (campo === "statoFlusso")
      return valore === "T" || filtri.annullati ? null : (this.filtroStati.find((s) => s.value === valore)?.stato ?? null);
    return super.testoFiltro(campo, valore, filtri);
  }

  readonly filtri = signal<FiltriRimborsi>(filtriRimborsiIniziali());
  readonly modulo = form(this.filtri, {
    submission: { action: async () => this.ricerca() },
  });
  readonly mostraStati = computed(() => !this.filtri().annullati);

  /** uid e UO solo quando non c'e' un dipendente selezionato. */
  readonly mostraUtente = computed(() => !this.account());

  readonly colonne = computed<ColonnaMissione<RimborsoMissione>[]>(() => [
    {
      id: "anno",
      header: "missione.form.anno",
      value: (r) => r.anno,
      align: "center",
    },
    {
      id: "numero",
      header: "missione.form.numero",
      value: (r) => r.numero,
      align: "right",
    },
    {
      id: "dataInserimento",
      header: "missione.form.data",
      value: (r) => r.dataInserimento,
      tipo: "data",
      align: "center",
    },
    ...(this.mostraUtente()
      ? [
          {
            id: "uid",
            header: "main.userid",
            value: (r: RimborsoMissione) => r.uid,
          },
          {
            id: "uoRich",
            header: "missione.form.uo",
            value: (r: RimborsoMissione) => r.uoRich,
          },
        ]
      : []),
    {
      id: "stato",
      header: "missione.form.stato",
      value: (r) => this.descrizioneStato(r),
      tipo: "stato",
      stato: (r) => aspettoStatoDocumento(r),
      align: "center",
    },
    {
      id: "destinazione",
      header: "missione.form.destinazione",
      value: (r) => r.destinazione,
    },
    { id: "oggetto", header: "missione.form.oggetto", value: (r) => r.oggetto },
    {
      id: "dataInizio",
      header: "rimborso-missione.form.data-inizio",
      value: (r) => r.dataInizioMissione,
      tipo: "dataOra",
      align: "center",
    },
    {
      id: "dataFine",
      header: "rimborso-missione.form.data-fine",
      value: (r) => r.dataFineMissione,
      tipo: "dataOra",
      align: "center",
    },
  ]);

  /** Con gli annullati il filtro "Stati" torna su "Tutti". */
  onAnnullati(attivi: boolean): void {
    if (attivi) this.filtri.update((v) => ({ ...v, statoFlusso: "T" }));
  }

  protected filtriIniziali(): FiltriRimborsi {
    return filtriRimborsiIniziali();
  }

  protected chiaveStato(): string {
    return "statoElencoRimborsiMissione";
  }

  protected rottaElenco(): string {
    return "/elenco-rimborsi-missione";
  }

  protected cerca(): Observable<RimborsoMissione[]> {
    const v = this.filtri();
    const stato: FiltroStato = v.annullati ? "T" : (v.statoFlusso ?? "T");
    return this.service.rimborsi(stato, {
      user: this.userWork(),
      anno: v.anno,
      uoRich: this.uoWork(),
      daNumero: v.daNumero,
      aNumero: v.aNumero,
      daData: dataFiltro(v.daData),
      aData: dataFiltro(v.aData),
      annoOrdine: v.annoOrdine,
      daNumeroOrdine: v.daNumeroOrdine,
      aNumeroOrdine: v.aNumeroOrdine,
      includiMissioniAnnullate: v.annullati ? "S" : null,
      cup: v.cup?.trim(),
      daDataMissione: dataFiltro(v.daDataMissione),
      aDataMissione: dataFiltro(v.aDataMissione),
    });
  }

  apriRimborso(r: RimborsoMissione): void {
    this.apri(r, `/rimborso-missione/${r.id}`);
  }

  stampa(r: RimborsoMissione): void {
    this.service.stampa("rimborso", r.id).subscribe({
      error: () =>
        this.ui.error(
          "Errore durante il processo di stampa del Rimborso di Missione",
        ),
    });
  }

  esportaExcel(): void {
    const rimborsi = this.risultati();
    if (!rimborsi?.length) return;
    const t = (k: string) => this.translate.instant(k) as string;
    const toDate = (v: unknown) => this.excelService.toDate(v);
    const conUtente = this.mostraUtente();
    const persone = this.scelta()?.persone ?? [];
    this.session.setRootValue("salvataggio", true);
    Promise.resolve(
      this.excelService.nominativi(
        conUtente ? rimborsi.map((r) => r.uid ?? "") : [],
        persone,
      ),
    )
      .then((nominativi) => {
        const colonne: ColonnaExcel<RimborsoMissione>[] = [
          { header: t("missione.form.anno"), value: (r) => r.anno },
          { header: t("missione.form.numero"), value: (r) => r.numero },
        ];
        if (conUtente) {
          colonne.push({
            header: "Cognome Nome",
            value: (r) => nominativi[r.uid ?? ""] || r.uid,
            maxWidth: 35,
          });
          colonne.push({
            header: t("missione.form.uo"),
            value: (r) => r.uoRich,
            align: "center",
          });
        }
        colonne.push(
          {
            header: t("missione.form.stato"),
            value: (r) => this.descrizioneStato(r),
            align: "center",
            tono: (r) => aspettoStatoDocumento(r).tono,
          },
          {
            header: t("missione.form.destinazione"),
            value: (r) => r.destinazione,
            maxWidth: 35,
          },
          {
            header: t("missione.form.oggetto"),
            value: (r) => r.oggetto,
            maxWidth: 60,
          },
          {
            header: t("rimborso-missione.form.data-inizio"),
            value: (r) => toDate(r.dataInizioMissione),
          },
          {
            header: t("rimborso-missione.form.data-fine"),
            value: (r) => toDate(r.dataFineMissione),
          },
          {
            header: t("elenco-rimborsi-missione.filter.anno-ordine"),
            value: (r) => r.ordineMissione?.anno ?? null,
            align: "center",
          },
          {
            header: "Numero Ordine",
            value: (r) => r.ordineMissione?.numero ?? null,
            align: "center",
          },
        );
        const oggi = new Date();
        return this.excelService.export(
          "ElencoRimborsiMissione_" + this.datePipe.transform(oggi, "yyyyMMdd"),
          "Rimborsi Missione",
          colonne,
          rimborsi,
          {
            title: "Elenco Rimborsi di Missione",
            subtitle: `Estratto il ${this.datePipe.transform(oggi, "dd/MM/yyyy HH:mm")} - ${rimborsi.length} ${rimborsi.length === 1 ? "rimborso" : "rimborsi"}`,
          },
        );
      })
      .catch((err) => this.erroreExcel(err, "dei Rimborsi di Missione"))
      .finally(() => this.session.setRootValue("salvataggio", false));
  }
}
