import { tornaIndietro } from '../../../core/elenchi/stato-elenco.service';
import { ChangeDetectionStrategy, Component, inject, Injector, OnInit, signal, computed, WritableSignal } from '@angular/core';
import { FieldTree, FormField, SchemaPathTree, disabled, form, maxLength } from '@angular/forms/signals';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable } from 'rxjs';

import { DataItPipe } from '../../../core/date/date-utils.service';
import { TooltipDirective } from '../../../shared/tooltip/tooltip.directive';
import { IconaComponent } from '../../../shared/icona/icona.component';
import { AllegatiOrdineComponent } from '../../../shared/allegati-ordine/allegati-ordine.component';
import { InfoAccountComponent } from '../../../shared/info-account/info-account.component';
import { SpuntaComponent } from '../../../shared/spunta/spunta.component';
import { CAMPI } from '../../../shared/campo';
import { TracciaModificheDirective } from '../../../shared/form/traccia-modifiche.directive';

import { AccountUtente } from '../../../core/modelli/modelli';
import { SessioneAppService } from '../../../core/sessione/sessione-app.service';
import { UiService } from '../../../core/ui/ui.service';
import { formatoData } from '../../annullamenti/annullamento-base';
import { CONFIG_MEZZI, ConfigMezzo } from './mezzo-config';
import { CAMPO_RICHIESTA, MezziService, RichiestaMezzo, Spostamento, TipoMezzo } from './mezzi.service';
import { ModificheService } from '../../../core/routing/modifiche-non-salvate';

const clona = <T>(v: T): T => (v === undefined ? v : structuredClone(v));

/** Percorso di uno spostamento: i due testi, al massimo 256 caratteri. */
interface Percorso {
  percorsoDa: string;
  percorsoA: string;
}

/** Spostamento in modifica: valori e form propri. "Annulla" li scarta, lo spostamento resta com'era. */
interface EditorSpostamento {
  valori: WritableSignal<Percorso>;
  modulo: FieldTree<Percorso>;
}

/**
 * Richieste collegate all'ordine di missione: taxi, auto a noleggio e auto propria. Una sola pagina per i tre
 * mezzi; le differenze (campi, testi, indirizzi) sono in CONFIG_MEZZI e il mezzo viene dai dati della rotta
 * (data.mezzo in app.routes.ts).
 */
@Component({
  selector: 'app-mezzo-ordine',
  imports: [
    FormField,
    DataItPipe,
    SpuntaComponent,
    ...CAMPI,
    TracciaModificheDirective,
    IconaComponent,
    TooltipDirective,
    TranslatePipe,
    AllegatiOrdineComponent,
    InfoAccountComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mezzo-ordine.component.html',
  styleUrl: './mezzo-ordine.scss',
  host: { '[attr.data-mezzo]': 'config.tipo' },
})
export class MezzoOrdineComponent implements OnInit {
  protected readonly service = inject(MezziService);
  protected readonly session = inject(SessioneAppService);
  protected readonly ui = inject(UiService);
  protected readonly modifiche = inject(ModificheService);
  private readonly injector = inject(Injector);

  readonly config: ConfigMezzo = CONFIG_MEZZI[inject(ActivatedRoute).snapshot.data['mezzo'] as TipoMezzo];

  readonly validazione = signal<string | undefined>(undefined);
  readonly idOrdineMissione = signal<string | undefined>(undefined);
  readonly account = signal<AccountUtente | null>(null);
  readonly modello = signal<RichiestaMezzo>({});
  /** undefined finche' la richiesta non e' salvata. */
  readonly spostamenti = signal<Spostamento[] | undefined>(undefined);
  readonly disabledfields = signal(true);
  readonly editing = signal(false);
  readonly confermato = signal(false);
  readonly inserimentoEffettuato = signal(false);
  readonly addSpostamento = signal(false);
  /** Spostamenti in modifica nella tabella, ciascuno con il proprio form. */
  readonly inModifica = signal<Map<Spostamento, EditorSpostamento>>(new Map());
  /** Auto propria: auto registrate e auto scelta nella tendina. */
  readonly autoProprie = signal<Record<string, unknown>[]>([]);
  readonly autoSelezionata = signal<Record<string, unknown> | null>(null);

  private backup: RichiestaMezzo = {};

  readonly modificabile = computed(() => this.validazione() === 'N');

  /** Note della richiesta (signal forms): modificabili solo in modifica; ripartono dalla richiesta a ogni caricamento. */
  private readonly campi = signal({ note: '' });
  protected readonly moduloNote = form(this.campi, (c) => {
    disabled(c.note, () => this.disabledfields());
  });

  /** Riga del nuovo spostamento. */
  readonly nuovoSpostamento = signal<Percorso>({ percorsoDa: '', percorsoA: '' });
  protected readonly moduloNuovo = form(this.nuovoSpostamento, (c) => this.regolePercorso(c));
  /** isDisabilitataModificaAuto(): richiesta salvata e non in modifica. */
  readonly inLettura = computed(() => !!this.modello().id && !this.editing());
  readonly titoloParams = computed(() => ({
    numeroOrdineMissione: this.modello().ordineMissione?.numero ?? '',
    dataOrdineMissione: formatoData(this.modello().ordineMissione?.dataInserimento),
  }));
  readonly puoEliminare = computed(
    () => !!this.modello().id && this.modificabile() && !(this.config.bloccoConfermato && this.confermato()),
  );

  ngOnInit(): void {
    if (!this.session.account()) return;
    const params = this.session.routeParams();
    this.validazione.set(params['validazione']);
    this.idOrdineMissione.set(params['idOrdineMissione']);
    const account = this.session.storageGet<AccountUtente>('accountWork') ?? null;
    this.account.set(account);
    if (this.config.tipo === 'autoPropria' && account) {
      this.service.autoProprie(account.login).subscribe((l) => this.autoProprie.set(l ?? []));
    }
    this.service.get(this.config.tipo, this.idOrdineMissione()!).subscribe((r) => {
      if (!r || r.id === undefined) {
        this.inizializzaDati();
        this.confermato.set(false);
      } else {
        this.service.spostamenti(this.config.tipo, r.id).subscribe((l) => this.spostamenti.set(l ?? []));
        this.caricaModello(r);
        this.confermato.set(r.ordineMissione?.stato === 'CON');
      }
    });
  }

  // ---- campi ----

  valore(campo: string): unknown {
    return this.modello()[campo];
  }

  /** Richiesta letta, ripristinata o salvata: le note del form ripartono dal suo valore. */
  private caricaModello(m: RichiestaMezzo): void {
    this.modello.set(m);
    this.campi.set({ note: (m[this.config.campoNote] as string | null | undefined) ?? '' });
  }

  /** Percorso da e a: al massimo 256 caratteri, bloccati se la richiesta non e' modificabile. */
  private regolePercorso(c: SchemaPathTree<Percorso>): void {
    for (const campo of [c.percorsoDa, c.percorsoA]) {
      maxLength(campo, 256);
      disabled(campo, () => !this.modificabile());
    }
  }

  imposta(campo: string, valore: unknown): void {
    this.modello.update((m) => ({ ...m, [campo]: valore }));
  }

  /** Le spunte si modificano solo dopo "Modifica" (o in una richiesta nuova), come gli altri campi. */
  spuntaDisabilitata(): boolean {
    return this.disabledfields();
  }

  /** changeAuto: la richiesta prende targa, marca, modello e polizza dell'auto scelta. */
  scegliAuto(auto: Record<string, unknown> | null): void {
    this.autoSelezionata.set(auto);
    if (auto) {
      this.modello.update((m) => ({
        ...m,
        targa: auto['targa'],
        marca: auto['marca'],
        modello: auto['modello'],
        polizzaAssicurativa: auto['polizzaAssicurativa'],
      }));
    }
  }

  descrizioneAuto(a: Record<string, unknown>): string {
    return `${a['targa']} - ${a['marca']} ${a['modello']} - Numero Polizza Assicurativa: ${a['polizzaAssicurativa']}`;
  }

  // ---- richiesta ----

  edit(): void {
    this.backup = clona(this.modello());
    this.editing.set(true);
    this.disabledfields.set(false);
  }

  undo(): void {
    this.caricaModello(clona(this.backup));
    this.editing.set(false);
    this.disabledfields.set(true);
  }

  save(): void {
    this.session.setRootValue('salvataggio', true);
    const m: RichiestaMezzo = { ...this.modello(), [this.config.campoNote]: this.campi().note || null };
    this.modello.set(m);
    if (m.id) {
      this.service.modify(this.config.tipo, m).subscribe({
        next: () => {
          this.session.setRootValue('salvataggio', false);
          this.modifiche.salvate();
          this.inserimentoEffettuato.set(true);
        },
        error: (e: HttpErrorResponse) => this.erroreSalvataggio(e),
      });
    } else {
      this.service.create(this.config.tipo, m).subscribe({
        next: (data) => {
          this.session.setRootValue('salvataggio', false);
          this.modifiche.salvate();
          this.caricaModello(data);
          this.inserimentoEffettuato.set(true);
        },
        error: (e: HttpErrorResponse) => this.erroreSalvataggio(e),
      });
    }
    this.disabledfields.set(true);
    this.editing.set(false);
  }

  private erroreSalvataggio(e: HttpErrorResponse): void {
    this.session.setRootValue('salvataggio', false);
    if (this.config.tipo === 'autoPropria') {
      if (e.status === 400) {
        this.autoSelezionata.set(null);
        this.caricaModello(clona(this.backup));
      }
    } else if (e.error && e.error.codiceErrore === 'ERRGEN') {
      alert('Errore AwesomeException: ' + e.error.messaggioErrore);
    }
    this.disabledfields.set(false);
  }

  confirmDelete(): void {
    const o = this.modello().ordineMissione;
    this.ui.confirmCRUD(
      `Confermi l'eliminazione ${this.config.eliminazione} per l'ordine di missione numero ${o?.numero} del ${formatoData(o?.dataInserimento)}?`,
      () =>
        this.esegui(this.service.delete(this.config.tipo, this.modello().id!), () => {
          this.inizializzaDati();
          this.spostamenti.set([]);
          this.editing.set(false);
          if (this.config.tipo === 'autoPropria') this.autoSelezionata.set(null);
        }),
    );
  }

  private inizializzaDati(): void {
    const id = this.idOrdineMissione()!;
    if (this.config.tipo === 'autoPropria') {
      this.service.datiPatente(this.account()?.login ?? '').subscribe((p) => {
        const patente = {
          numeroPatente: p?.['numero'],
          dataRilascioPatente: p?.['dataRilascio'],
          dataScadenzaPatente: p?.['dataScadenza'],
          entePatente: p?.['ente'],
        };
        this.caricaModello({ ...patente });
        this.service.ordine(id).subscribe((data) => {
          this.modello.update((m) => ({ ...m, ordineMissione: data }));
        });
      });
    } else {
      this.caricaModello({});
      this.service.ordine(id).subscribe((data) => {
        this.modello.update((m) => ({ ...m, ordineMissione: data }));
      });
    }
  }

  // ---- spostamenti ----

  aggiungiRigaSpostamento(): void {
    this.addSpostamento.set(true);
    this.moduloNuovo().reset({ percorsoDa: '', percorsoA: '' });
  }

  undoAddSpostamento(): void {
    this.moduloNuovo().reset({ percorsoDa: '', percorsoA: '' });
    this.addSpostamento.set(false);
  }

  insertSpostamento(): void {
    const riga = { ...this.nuovoSpostamento(), [CAMPO_RICHIESTA[this.config.tipo]]: this.modello() };
    this.esegui(this.service.createSpostamento(this.config.tipo, riga), (data) => {
      this.spostamenti.update((l) => [...(l ?? []), data]);
      this.undoAddSpostamento();
    });
  }

  /** Form dello spostamento in modifica, undefined se la riga non e' in modifica. */
  editorRiga(s: Spostamento): EditorSpostamento | undefined {
    return this.inModifica().get(s);
  }

  editSpostamento(s: Spostamento): void {
    const valori = signal<Percorso>({ percorsoDa: s.percorsoDa ?? '', percorsoA: s.percorsoA ?? '' });
    const modulo = form(valori, (c) => this.regolePercorso(c), { injector: this.injector });
    this.inModifica.update((m) => new Map(m).set(s, { valori, modulo }));
  }

  /** "Annulla" sulla riga: le modifiche vengono scartate. */
  undoSpostamento(s: Spostamento): void {
    this.inModifica.update((m) => {
      const n = new Map(m);
      n.delete(s);
      return n;
    });
  }

  modifySpostamento(s: Spostamento): void {
    const editor = this.inModifica().get(s);
    if (!editor) return;
    const modificato: Spostamento = { ...s, ...editor.valori() };
    this.esegui(this.service.modifySpostamento(this.config.tipo, modificato), () => {
      this.spostamenti.update((l) => (l ?? []).map((x) => (x === s ? modificato : x)));
      this.undoSpostamento(s);
    });
  }

  confirmDeleteSpostamento(index: number): void {
    const s = this.spostamenti()![index];
    this.ui.confirmCRUD(`Confermi l'eliminazione dello spostamento da  ${s.percorsoDa} a ${s.percorsoA}?`, () =>
      this.esegui(this.service.deleteSpostamento(this.config.tipo, s.id!), () =>
          this.spostamenti.update((l) => (l ?? []).filter((_, i) => i !== index)),
        ),
    );
  }

  // ---- uscita e stampa ----

  /**
   * "Chiudi": si torna sempre indietro (le modifiche non salvate le chiede la guardia "Esci senza salvare"). Solo una
   * richiesta appena inserita in questa visita e ancora senza spostamenti chiede di aggiungerne almeno uno.
   */
  previousPage(): void {
    if (this.inserimentoEffettuato() && !this.spostamenti()?.length) {
      this.ui.error('Per salvare le modifiche e tornare indietro, inserire almeno uno spostamento');
      return;
    }
    tornaIndietro();
  }

  stampa(): void {
    if (!this.spostamenti()?.length) {
      this.ui.error('Per stampare il report, inserire almeno uno spostamento');
    } else {
      window.open(`${this.config.stampa}?idMissione=${this.idOrdineMissione()}`, '_blank');
    }
  }

  protected esegui<T>(chiamata: Observable<T>, ok: (v: T) => void): void {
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
