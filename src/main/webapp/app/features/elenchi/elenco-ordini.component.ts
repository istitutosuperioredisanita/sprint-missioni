import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from "@angular/core";
import { FormField, FormRoot, form } from "@angular/forms/signals";
import { TranslatePipe, TranslateService } from "@ngx-translate/core";
import { DatePipe } from "@angular/common";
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
  OrdineMissione,
  STATO_RIMBORSO_ORDINE,
} from "./elenchi.service";
import { IconaComponent } from "../../shared/icona/icona.component";
import { FiltriAttiviComponent } from "./filtri-attivi.component";
import { SpuntaComponent } from '../../shared/spunta/spunta.component';
import { CAMPI } from '../../shared/campo';

interface FiltriOrdini {
  anno: number | null;
  daNumero: number | null;
  aNumero: number | null;
  daData: Date | null;
  aData: Date | null;
  daDataMissione: Date | null;
  aDataMissione: Date | null;
  statoOrdine: string | null;
  statoFlusso: FiltroStato | null;
  annullati: boolean;
  richiestaAnticipo: boolean;
  anticipoEffettuato: boolean;
  respGruppo: boolean;
  cup: string;
}

function filtriOrdiniIniziali(): FiltriOrdini {
  return {
    anno: null,
    daNumero: null,
    aNumero: null,
    daData: null,
    aData: null,
    daDataMissione: null,
    aDataMissione: null,
    statoOrdine: "",
    statoFlusso: "T",
    annullati: false,
    richiestaAnticipo: false,
    anticipoEffettuato: false,
    respGruppo: false,
    cup: "",
  };
}

/**
 * Elenco degli ordini di missione (rotta '#/elenco-ordini-missione').
 */
@Component({
  selector: "app-elenco-ordini",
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
  templateUrl: "./elenco-ordini.component.html",
  styleUrls: ["../../shared/elenco/sezione.scss", "./elenchi.scss"],
})
export class ElencoOrdiniComponent extends ElencoBase<
  OrdineMissione,
  FiltriOrdini
> {
  private readonly service = inject(ElenchiService);
  private readonly translate = inject(TranslateService);

  /** Stato della riga; per un documento respinto lo stato del respingimento (es. "Respinto da Uo Spesa"). */
  private descrizioneStato(d: OrdineMissione): string | undefined {
    const respinto = statoRespinto(d);
    return respinto
      ? (this.translate.instant(respinto) as string)
      : d.decodeStato;
  }
  private readonly datePipe = inject(DatePipe);

  readonly filtroStati = FILTRO_STATI;
  readonly statiOrdine = STATO_RIMBORSO_ORDINE;

  protected readonly descrizioneFiltri: DescrizioneFiltro<FiltriOrdini>[] = [
    { campo: "anno", etichetta: "elenco-ordini-missione.filter.anno" },
    { campo: "statoOrdine", etichetta: "elenco-ordini-missione.filter.ordini-missione" },
    { campo: "statoFlusso", etichetta: "elenco-ordini-missione.filter.stati" },
    { campo: "daNumero", etichetta: "elenco-ordini-missione.filter.da-numero", avanzato: true },
    { campo: "aNumero", etichetta: "elenco-ordini-missione.filter.a-numero", avanzato: true },
    { campo: "cup", etichetta: "missione.form.cup", avanzato: true },
    { campo: "daData", etichetta: "elenco-ordini-missione.filter.da-data", avanzato: true },
    { campo: "aData", etichetta: "elenco-ordini-missione.filter.a-data", avanzato: true },
    { campo: "daDataMissione", etichetta: "elenco-ordini-missione.filter.da-data-missione", avanzato: true },
    { campo: "aDataMissione", etichetta: "elenco-ordini-missione.filter.a-data-missione", avanzato: true },
    { campo: "annullati", etichetta: "elenco-ordini-missione.filter.annullati", avanzato: true },
    { campo: "richiestaAnticipo", etichetta: "elenco-ordini-missione.filter.richiesta-anticipo", avanzato: true },
    { campo: "anticipoEffettuato", etichetta: "elenco-ordini-missione.filter.anticipo-effettuato", avanzato: true },
    { campo: "respGruppo", etichetta: "ordine-missione.form.responsabile-gruppo", avanzato: true },
  ];

  readonly filtri = signal<FiltriOrdini>(filtriOrdiniIniziali());
  readonly modulo = form(this.filtri, {
    submission: { action: async () => this.ricerca() },
  });
  private readonly valori = this.filtri.asReadonly();
  /** "Stati" non ha senso con gli annullati o con un filtro sui rimborsi. */
  readonly mostraStati = computed(() => {
    const v = this.valori();
    return !v.annullati && !(v.statoOrdine && v.statoOrdine !== "T");
  });
  readonly mostraAnticipoEffettuato = computed(
    () => !!this.valori().richiestaAnticipo,
  );

  /** Colonna "Anticipo effettuato" e colonne utente decise al momento della ricerca. */
  private readonly colonnaAnticipo = signal(false);
  private readonly respGruppoRicerca = signal(false);
  readonly mostraUtente = computed(
    () => !(this.account() && !this.respGruppoRicerca()),
  );

  readonly colonne = computed<ColonnaMissione<OrdineMissione>[]>(() => [
    {
      id: "anno",
      header: "missione.form.anno",
      value: (o) => o.anno,
      align: "center",
    },
    {
      id: "numero",
      header: "missione.form.numero",
      value: (o) => o.numero,
      align: "right",
    },
    {
      id: "dataInserimento",
      header: "missione.form.data",
      value: (o) => o.dataInserimento,
      tipo: "data",
      align: "center",
    },
    ...(this.mostraUtente()
      ? [
          {
            id: "uid",
            header: "main.userid",
            value: (o: OrdineMissione) => o.uid,
          },
          {
            id: "uoRich",
            header: "missione.form.uo",
            value: (o: OrdineMissione) => o.uoRich,
          },
        ]
      : []),
    {
      id: "stato",
      header: "missione.form.stato",
      value: (o) => this.descrizioneStato(o),
      tipo: "stato",
      stato: (o) => aspettoStatoDocumento(o),
      align: "center",
    },
    {
      id: "destinazione",
      header: "missione.form.destinazione",
      value: (o) => o.destinazione,
    },
    { id: "oggetto", header: "missione.form.oggetto", value: (o) => o.oggetto },
    {
      id: "richiestaAnticipo",
      header: "elenco-ordini-missione.form.richiesta-anticipo",
      value: (o) => o.richiestaAnticipo,
      align: "center",
    },
    ...(this.colonnaAnticipo()
      ? [
          {
            id: "anticipoEffettuato",
            header: "elenco-ordini-missione.form.anticipo-effettuato",
            value: (o: OrdineMissione) => o.anticipoEffettuato,
            align: "center" as const,
          },
        ]
      : []),
    {
      id: "dataInizio",
      header: "ordine-missione.form.data-inizio",
      value: (o) => o.dataInizioMissione,
      tipo: "dataOra",
      align: "center",
    },
    {
      id: "dataFine",
      header: "ordine-missione.form.data-fine",
      value: (o) => o.dataFineMissione,
      tipo: "dataOra",
      align: "center",
    },
  ]);

  // i due filtri di stato si escludono a vicenda (onChangeStatoOrdineMissione / onChangeFiltroStati)
  onStatoOrdine(valore: string | null): void {
    if (valore && valore !== "T")
      this.filtri.update((v) => ({ ...v, statoFlusso: null }));
  }

  onStatoFlusso(valore: FiltroStato | null): void {
    if (valore && valore !== "T")
      this.filtri.update((v) => ({ ...v, statoOrdine: null }));
  }

  /** Senza richiesta di anticipo non ha senso il filtro "anticipo effettuato". */
  onRichiestaAnticipo(attiva: boolean): void {
    if (!attiva)
      this.filtri.update((v) => ({ ...v, anticipoEffettuato: false }));
  }

  /** Stati come nelle select; "Tutti" e gli stati ignorati con gli annullati non sono filtri. */
  protected override testoFiltro(
    campo: keyof FiltriOrdini & string,
    valore: unknown,
    filtri: FiltriOrdini,
  ): string | null {
    if (campo === "statoOrdine")
      return valore === "T" ? null : (this.statiOrdine.find((s) => s.value === valore)?.stato ?? null);
    if (campo === "statoFlusso")
      return valore === "T" || filtri.annullati ? null : (this.filtroStati.find((s) => s.value === valore)?.stato ?? null);
    return super.testoFiltro(campo, valore, filtri);
  }

  /** Senza richiesta di anticipo cade anche "anticipo effettuato". */
  protected override azzeramentoFiltro(campo: keyof FiltriOrdini & string): Partial<FiltriOrdini> {
    const base = super.azzeramentoFiltro(campo);
    return campo === "richiestaAnticipo" ? { ...base, anticipoEffettuato: false } : base;
  }

  protected filtriIniziali(): FiltriOrdini {
    return filtriOrdiniIniziali();
  }

  protected chiaveStato(): string {
    return "statoElencoOrdiniMissione";
  }

  protected rottaElenco(): string {
    return "/elenco-ordini-missione";
  }

  protected override prepara(): void {
    const v = this.filtri();
    this.colonnaAnticipo.set(!!v.richiestaAnticipo);
    this.respGruppoRicerca.set(!!v.respGruppo);
  }

  protected cerca(): Observable<OrdineMissione[]> {
    const v = this.filtri();
    const stato: FiltroStato = v.annullati ? "T" : (v.statoFlusso ?? "T");
    const filtroAnticipo = v.richiestaAnticipo
      ? v.anticipoEffettuato
        ? "EFFETTUATO"
        : "NON_EFFETTUATO"
      : null;
    return this.service.ordini(
      stato,
      {
        user: this.userWork(),
        anno: v.anno,
        uoRich: this.uoWork(),
        daNumero: v.daNumero,
        aNumero: v.aNumero,
        daData: dataFiltro(v.daData),
        aData: dataFiltro(v.aData),
        includiMissioniAnnullate: v.annullati ? "S" : null,
        respGruppo: v.respGruppo ? "S" : null,
        cup: v.cup?.trim(),
        daDataMissione: dataFiltro(v.daDataMissione),
        aDataMissione: dataFiltro(v.aDataMissione),
        giaRimborsato: v.statoOrdine,
      },
      filtroAnticipo,
    );
  }

  apriOrdine(o: OrdineMissione): void {
    this.apri(o, `/ordine-missione/${o.id}`);
  }

  stampa(o: OrdineMissione): void {
    this.service.stampa("ordine", o.id).subscribe({
      error: () =>
        this.ui.error(
          "Errore durante il processo di stampa dell' Ordine di Missione",
        ),
    });
  }

  esportaExcel(): void {
    const ordini = this.risultati();
    if (!ordini?.length) return;
    const t = (k: string) => this.translate.instant(k) as string;
    const toDate = (v: unknown) => this.excelService.toDate(v);
    const conUtente = this.mostraUtente();
    const persone = this.scelta()?.persone ?? [];
    this.session.setRootValue("salvataggio", true);
    Promise.resolve(
      this.excelService.nominativi(
        conUtente ? ordini.map((o) => o.uid ?? "") : [],
        persone,
      ),
    )
      .then((nominativi) => {
        const colonne: ColonnaExcel<OrdineMissione>[] = [
          { header: t("missione.form.anno"), value: (o) => o.anno },
          { header: t("missione.form.numero"), value: (o) => o.numero },
        ];
        if (conUtente) {
          colonne.push({
            header: "Cognome Nome",
            value: (o) => nominativi[o.uid ?? ""] || o.uid,
            maxWidth: 35,
          });
          colonne.push({
            header: t("missione.form.uo"),
            value: (o) => o.uoRich,
            align: "center",
          });
        }
        colonne.push(
          {
            header: t("missione.form.stato"),
            value: (o) => this.descrizioneStato(o),
            align: "center",
            tono: (o) => aspettoStatoDocumento(o).tono,
          },
          {
            header: t("missione.form.destinazione"),
            value: (o) => o.destinazione,
            maxWidth: 35,
          },
          {
            header: t("missione.form.oggetto"),
            value: (o) => o.oggetto,
            maxWidth: 60,
          },
          {
            header: t("elenco-ordini-missione.form.richiesta-anticipo"),
            value: (o) => o.richiestaAnticipo,
            align: "center",
          },
        );
        if (this.colonnaAnticipo()) {
          colonne.push({
            header: t("elenco-ordini-missione.form.anticipo-effettuato"),
            value: (o) => o.anticipoEffettuato,
            align: "center",
          });
        }
        colonne.push(
          {
            header: t("ordine-missione.form.data-inizio"),
            value: (o) => toDate(o.dataInizioMissione),
          },
          {
            header: t("ordine-missione.form.data-fine"),
            value: (o) => toDate(o.dataFineMissione),
          },
        );
        const oggi = new Date();
        return this.excelService.export(
          "ElencoOrdiniMissione_" + this.datePipe.transform(oggi, "yyyyMMdd"),
          "Ordini Missione",
          colonne,
          ordini,
          {
            title: "Elenco Ordini di Missione",
            subtitle: `Estratto il ${this.datePipe.transform(oggi, "dd/MM/yyyy HH:mm")} - ${ordini.length} ${ordini.length === 1 ? "ordine" : "ordini"}`,
          },
        );
      })
      .catch((err) => this.erroreExcel(err, "degli Ordini di Missione"))
      .finally(() => this.session.setRootValue("salvataggio", false));
  }
}
