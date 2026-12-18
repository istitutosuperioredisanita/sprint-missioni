import { DatePipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
} from "@angular/core";
import { FormField, FormRoot, form } from "@angular/forms/signals";
import { TranslatePipe } from "@ngx-translate/core";
import { Observable } from "rxjs";

import {
  ColonnaMissione,
  TabellaMissioniComponent,
} from "../../shared/elenco/tabella-missioni.component";
import { InfoAccountComponent } from "../../shared/info-account/info-account.component";
import { UtenteLavoroComponent } from "../../shared/utente-lavoro/utente-lavoro.component";
import { DescrizioneFiltro } from "./elenco-base";
import { ElencoMissioniBase, TestiElencoMissioni } from "./elenco-missioni";
import {
  dataFiltro,
  FILTRO_STATI,
  FiltroStato,
  RimborsoMissione,
} from "./elenchi.service";
import { IconaComponent } from "../../shared/icona/icona.component";
import { FiltriAttiviComponent } from "./filtri-attivi.component";
import { SpuntaComponent } from '../../shared/spunta/spunta.component';
import { CAMPI } from '../../shared/campo';
import { StatoVuotoComponent } from '../../shared/stato-vuoto/stato-vuoto.component';
import { ScheletroComponent } from '../../shared/scheletro/scheletro.component';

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
  imports: [ScheletroComponent, StatoVuotoComponent, 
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
  styleUrl: "./elenchi.scss",
})
export class ElencoRimborsiComponent extends ElencoMissioniBase<
  RimborsoMissione,
  FiltriRimborsi
> {

  protected readonly testi: TestiElencoMissioni = {
    prefisso: "rimborso-missione",
    tipo: "rimborso",
    erroreStampa: "del Rimborso di Missione",
    file: "ElencoRimborsiMissione",
    foglio: "Rimborsi Missione",
    titolo: "Elenco Rimborsi di Missione",
    singolare: "rimborso",
    plurale: "rimborsi",
    erroreExcel: "dei Rimborsi di Missione",
  };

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
    ...this.colonneIniziali(),
    ...this.colonneDate(),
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


  esportaExcel(): void {
    this.esportaRisultati((t, data) => [
      { header: t("rimborso-missione.form.data-inizio"), value: (r) => data(r.dataInizioMissione) },
      { header: t("rimborso-missione.form.data-fine"), value: (r) => data(r.dataFineMissione) },
      { header: t("elenco-rimborsi-missione.filter.anno-ordine"), value: (r) => r.ordineMissione?.anno ?? null, align: "center" },
      { header: "Numero Ordine", value: (r) => r.ordineMissione?.numero ?? null, align: "center" },
    ]);
  }
}
