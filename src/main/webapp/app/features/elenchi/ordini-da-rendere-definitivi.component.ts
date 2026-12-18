import {
  ChangeDetectionStrategy,
  Component,
  inject,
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
import { DescrizioneFiltro, ElencoBase } from "./elenco-base";
import { dataFiltro, ElenchiService, OrdineMissione } from "./elenchi.service";
import { IconaComponent } from "../../shared/icona/icona.component";
import { FiltriAttiviComponent } from "./filtri-attivi.component";
import { CAMPI } from '../../shared/campo';
import { StatoVuotoComponent } from '../../shared/stato-vuoto/stato-vuoto.component';
import { ScheletroComponent } from '../../shared/scheletro/scheletro.component';

interface FiltriDefinitivi {
  anno: number | null;
  daNumero: number | null;
  aNumero: number | null;
  daData: Date | null;
  aData: Date | null;
}

function filtriDefinitiviIniziali(): FiltriDefinitivi {
  return {
    anno: null,
    daNumero: null,
    aNumero: null,
    daData: null,
    aData: null,
  };
}

/**
 * Ordini di missione da rendere definitivi (rotta '#/ordini-missione-da-rendere-definitivi').
 * L'ordine si apre in modalita' 'D' ('#/ordine-missione/{id}/D').
 */
@Component({
  selector: "app-ordini-da-rendere-definitivi",
  imports: [ScheletroComponent, StatoVuotoComponent, 
    IconaComponent,
    FormField,
    FormRoot,
    ...CAMPI,
    TranslatePipe,
    InfoAccountComponent,
    TabellaMissioniComponent,
    FiltriAttiviComponent,
    UtenteLavoroComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: "./ordini-da-rendere-definitivi.component.html",
  styleUrl: "./elenchi.scss",
})
export class OrdiniDaRendereDefinitiviComponent extends ElencoBase<
  OrdineMissione,
  FiltriDefinitivi
> {
  protected override readonly conExcel = false;
  private readonly service = inject(ElenchiService);

  readonly filtri = signal<FiltriDefinitivi>(filtriDefinitiviIniziali());
  readonly modulo = form(this.filtri, {
    submission: { action: async () => this.ricerca() },
  });

  readonly colonne: ColonnaMissione<OrdineMissione>[] = [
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
    { id: "uid", header: "main.userid", value: (o) => o.uid },
    {
      id: "destinazione",
      header: "missione.form.destinazione",
      value: (o) => o.destinazione,
    },
    { id: "oggetto", header: "missione.form.oggetto", value: (o) => o.oggetto },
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
  ];

  /** La pagina dell'ordine non chiede il ripristino per questa chiave: la ricerca riparte da zero. */
  protected chiaveStato(): string {
    return "statoElencoOrdiniDaRendereDefinitivi";
  }

  protected rottaElenco(): string {
    return "/ordini-missione-da-rendere-definitivi";
  }

  protected readonly descrizioneFiltri: DescrizioneFiltro<FiltriDefinitivi>[] = [
    { campo: "anno", etichetta: "elenco-ordini-missione.filter.anno" },
    { campo: "daNumero", etichetta: "elenco-ordini-missione.filter.da-numero" },
    { campo: "aNumero", etichetta: "elenco-ordini-missione.filter.a-numero" },
    { campo: "daData", etichetta: "elenco-ordini-missione.filter.da-data" },
    { campo: "aData", etichetta: "elenco-ordini-missione.filter.a-data" },
  ];

  protected filtriIniziali(): FiltriDefinitivi {
    return filtriDefinitiviIniziali();
  }

  protected cerca(): Observable<OrdineMissione[]> {
    const v = this.filtri();
    return this.service.ordiniDaRendereDefinitivi({
      user: this.userWork(),
      anno: v.anno,
      daNumero: v.daNumero,
      aNumero: v.aNumero,
      daData: dataFiltro(v.daData),
      aData: dataFiltro(v.aData),
      uoRich: this.uoWork(),
    });
  }

  apriOrdine(o: OrdineMissione): void {
    this.apri(o, `/ordine-missione/${o.id}/D`);
  }
}
