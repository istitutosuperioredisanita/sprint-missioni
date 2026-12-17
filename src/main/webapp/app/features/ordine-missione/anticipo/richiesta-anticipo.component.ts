import { tornaIndietro } from '../../../core/elenchi/stato-elenco.service';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormField, disabled, form, min, required } from '@angular/forms/signals';
import { TooltipDirective } from '../../../shared/tooltip/tooltip.directive';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable } from 'rxjs';

import { AccountUtente } from '../../../core/modelli/modelli';
import { SessioneAppService } from '../../../core/sessione/sessione-app.service';
import { UiService } from '../../../core/ui/ui.service';
import { AllegatiOrdineComponent } from '../../../shared/allegati-ordine/allegati-ordine.component';
import { InfoAccountComponent } from '../../../shared/info-account/info-account.component';
import { formatoData } from '../../annullamenti/annullamento-base';
import { MezziService, OrdineCollegato } from '../mezzi/mezzi.service';
import { IconaComponent } from '../../../shared/icona/icona.component';
import { CAMPI } from '../../../shared/campo';
import { TracciaModificheDirective } from '../../../shared/form/traccia-modifiche.directive';
import { ModificheService } from '../../../core/routing/modifiche-non-salvate';

interface Anticipo {
  id?: number;
  importo?: number | null;
  note?: string;
  ordineMissione?: OrdineCollegato;
  [key: string]: unknown;
}

/**
 * Richiesta di anticipo dell'ordine di missione (rotta '#/ordine-missione/richiesta-anticipo/:idOrdineMissione/:validazione?').
 */
@Component({
  selector: 'app-richiesta-anticipo',
  imports: [IconaComponent, FormField, ...CAMPI, TracciaModificheDirective, TooltipDirective, TranslatePipe, AllegatiOrdineComponent, InfoAccountComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './richiesta-anticipo.component.html',
  styleUrls: ['../../../shared/elenco/sezione.scss', '../mezzi/mezzo-ordine.scss'],
  styles: `
    .anticipo__campi {
      display: grid;
      grid-template-columns: minmax(200px, 320px) 1fr;
      gap: 12px 16px;
    }
    .anticipo__note {
      grid-column: 1 / -1;
    }
    @media (max-width: 700px) {
      .anticipo__campi {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class RichiestaAnticipoComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly mezzi = inject(MezziService);
  private readonly session = inject(SessioneAppService);
  private readonly ui = inject(UiService);
  private readonly modifiche = inject(ModificheService);

  readonly validazione = signal<string | undefined>(undefined);
  readonly idOrdineMissione = signal<string | undefined>(undefined);
  readonly account = signal<AccountUtente | null>(null);
  readonly modello = signal<Anticipo>({});
  readonly confermato = signal(false);

  /** Campi modificabili: validazione 'N' e ordine non confermato. */
  readonly modificabile = computed(() => this.validazione() === 'N' && !this.confermato());
  /** Importo e note (signal forms): importo obbligatorio, entrambi bloccati quando l'anticipo non e' modificabile. */
  private readonly campi = signal<{ importo: number | null; note: string }>({ importo: null, note: '' });
  protected readonly modulo = form(this.campi, (c) => {
    required(c.importo);
    min(c.importo, 0);
    disabled(c.importo, () => !this.modificabile());
    disabled(c.note, () => !this.modificabile());
  });
  readonly valido = computed(() => {
    const i = this.campi().importo;
    return i !== null && !Number.isNaN(i);
  });
  readonly titoloParams = computed(() => ({
    numeroOrdineMissione: this.modello().ordineMissione?.numero ?? '',
    dataOrdineMissione: formatoData(this.modello().ordineMissione?.dataInserimento),
  }));

  ngOnInit(): void {
    if (!this.session.account()) return;
    const params = this.session.routeParams();
    this.validazione.set(params['validazione']);
    this.idOrdineMissione.set(params['idOrdineMissione']);
    this.account.set(this.session.storageGet<AccountUtente>('accountWork') ?? null);
    this.http
      .get<Anticipo | null>('api/rest/ordineMissione/anticipo/get', { params: { idMissione: this.idOrdineMissione()! } })
      .subscribe((a) => {
        if (!a || a.id === undefined) {
          this.inizializzaDati();
          this.confermato.set(false);
        } else {
          this.carica(a);
          this.confermato.set(a.ordineMissione?.stato === 'CON');
        }
      });
  }

  /** Anticipo letto o salvato: i campi del form ripartono dai suoi valori. */
  private carica(a: Anticipo): void {
    this.modello.set(a);
    this.campi.set({ importo: a.importo ?? null, note: a.note ?? '' });
  }

  save(): void {
    const m: Anticipo = { ...this.modello(), importo: this.campi().importo, note: this.campi().note || undefined };
    if (m.id) {
      this.esegui(this.http.put('api/rest/ordineMissione/anticipo/modify', m), () => undefined);
    } else {
      this.esegui(this.http.post<Anticipo>('api/rest/ordineMissione/anticipo/create', m), (data) => this.carica(data));
    }
  }

  confirmDelete(): void {
    const o = this.modello().ordineMissione;
    this.ui.confirmCRUD(
      `Confermi l'eliminazione della richiesta di anticipo per l'ordine di missione numero ${o?.numero} del ${formatoData(o?.dataInserimento)}?`,
      () => this.esegui(this.http.delete(`api/rest/ordineMissione/anticipo/${this.modello().id}`), () => this.inizializzaDati()),
    );
  }

  previousPage(): void {
    tornaIndietro();
  }

  linkStampa(): string {
    return `api/rest/public/printOrdineMissioneAnticipo?idMissione=${this.idOrdineMissione()}`;
  }

  private inizializzaDati(): void {
    this.mezzi.ordine(this.idOrdineMissione()!).subscribe((data) => this.carica({ ordineMissione: data }));
  }

  private esegui<T>(chiamata: Observable<T>, ok: (v: T) => void): void {
    this.session.setRootValue('salvataggio', true);
    chiamata.subscribe({
      next: (v) => {
        this.session.setRootValue('salvataggio', false);
        this.modifiche.salvate();
        ok(v);
      },
      error: () => this.session.setRootValue('salvataggio', false),
    });
  }
}
