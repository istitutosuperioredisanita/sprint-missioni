import { formattaData } from '../../core/date/date-utils.service';
import { sostituisciIndirizzo, tornaIndietro } from '../../core/elenchi/stato-elenco.service';
import { computed, Directive, inject, OnInit, signal } from '@angular/core';
import { disabled, form } from '@angular/forms/signals';
import { Observable } from 'rxjs';

import { isApplicationError } from '../../core/http/app-error.interceptor';
import { DateService } from '../../core/date/date-utils.service';
import { AccountUtente } from '../../core/modelli/modelli';
import { ProxyService } from '../../core/proxy/proxy.service';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { UiService } from '../../core/ui/ui.service';
import { SceltaUtenteLavoro } from '../../shared/utente-lavoro/utente-lavoro.component';
import { AnnullamentiService, DocumentoFlusso, Missione, TipoAnnullamento } from './annullamenti.service';
import { ModificheService } from '../../core/routing/modifiche-non-salvate';

/** Campi dell'account copiati nell'annullamento nuovo (inizializzaFormPerInserimento). */
function datiRichiedente(account: AccountUtente, uoRich: string): Partial<DocumentoFlusso> {
  const a = account as Record<string, string | undefined>;
  return {
    nominativo: `${a['lastName'] ?? ''} ${a['firstName'] ?? ''}`.trim(),
    qualificaRich: a['profilo'],
    livelloRich: a['livello'],
    codiceFiscale: a['codice_fiscale'],
    dataNascita: a['data_nascita'],
    luogoNascita: a['comune_nascita'],
    validato: 'N',
    datoreLavoroRich: a['struttura_appartenenza'],
    matricola: a['matricola'],
    uoRich,
    cdsRich: a['codice_uo']?.substring(0, 3) ?? '',
    uid: account.login,
  };
}

/** Dati anagrafici della missione riportati sull'annullamento (reloadOrdineMissione / reloadRimborsoMissione). */
const CAMPI_RICHIEDENTE = [
  'comuneResidenzaRich',
  'indirizzoResidenzaRich',
  'domicilioFiscaleRich',
  'datoreLavoroRich',
  'contrattoRich',
  'qualificaRich',
  'livelloRich',
] as const;

/** Valori modificabili dal form dell'annullamento. */
export interface CampiAnnullamento {
  motivo: string;
  consentiRimborso: boolean;
}

/**
 * Comportamento comune alle pagine di annullamento di ordini e rimborsi:
 * - nuovo annullamento: scelta del dipendente (app-utente-lavoro) e del documento da annullare;
 * - annullamento esistente ('#/annullamento-...-missione/{id}/{validazione}'): caricamento e azioni del flusso;
 * - salvataggio in bozza, conferma, validazione, respingimento, eliminazione, con la barra "Operazione in corso".
 */
@Directive()
export abstract class AnnullamentoBase<A extends DocumentoFlusso, M extends Missione> implements OnInit {
  protected readonly ui = inject(UiService);
  protected readonly session = inject(SessioneAppService);
  protected readonly proxy = inject(ProxyService);
  protected readonly dateService = inject(DateService);
  protected readonly service = inject(AnnullamentiService);
  protected readonly modifiche = inject(ModificheService);

  protected abstract readonly tipo: TipoAnnullamento;
  /** Nome del campo che contiene il documento annullato: 'ordineMissione' o 'rimborsoMissione'. */
  protected abstract readonly campoMissione: 'ordineMissione' | 'rimborsoMissione';
  protected abstract readonly campoIdMissione: 'idOrdineMissione' | 'idRimborsoMissione';
  /** Documenti annullabili del dipendente. */
  protected abstract daAnnullare(user: string): Observable<M[]>;
  /** Annullamento non piu' modificabile (impostaDisabilitaAnnullamento). */
  protected abstract bloccato(a: A): boolean;
  /** Utente che valida la UO (gestioneUtenteAbilitatoValidare). */
  protected abstract abilitatoValidare(uo: string | undefined, a: A | null): boolean;
  /** Dopo il caricamento o il salvataggio (allegati, mandato...). */
  protected caricato(_a: A): void {
    // niente da fare: le pagine che ne hanno bisogno lo ridefiniscono
  }

  readonly idMissione = signal<string | undefined>(undefined);
  readonly validazione = signal<string | undefined>(undefined);
  readonly annullamento = signal<A | null>(null);
  readonly account = signal<AccountUtente | null>(null);
  readonly special = signal<boolean | null>(null);
  readonly uoLavoro = signal<string | null>(null);
  readonly elenco = signal<M[] | null>(null);
  readonly oggi = signal<Date>(new Date());
  readonly utenteAbilitatoValidareUo = signal(false);

  readonly missione = computed<M | null>(() => (this.annullamento()?.[this.campoMissione] as M | undefined) ?? null);
  readonly esiste = computed(() => !!this.annullamento()?.id);
  readonly disabilitato = computed(() => {
    const a = this.annullamento();
    return !!a && this.esiste() && this.bloccato(a);
  });
  readonly stato = computed(() => this.annullamento()?.stato);
  readonly daValidare = computed(() => this.validazione() === 'S');

  /** "Salva in bozza": nuovo, in bozza, oppure confermato e in mano a chi valida la UO. */
  readonly puoSalvare = computed(
    () =>
      !!this.missione() &&
      !this.validazione() &&
      !this.disabilitato() &&
      (!this.esiste() || this.stato() === 'INS' || (this.stato() === 'CON' && this.utenteAbilitatoValidareUo())),
  );
  readonly puoEliminare = computed(() => this.esiste() && !this.daValidare() && this.stato() === 'INS' && !this.disabilitato());
  /** Il motivo non si modifica piu' quando e' confermato e l'utente non valida la UO. */
  readonly motivoBloccato = computed(() => this.disabilitato() || (this.stato() === 'CON' && !this.utenteAbilitatoValidareUo()));

  /**
   * Campi modificabili dell'annullamento (signal forms): il motivo e, solo per l'annullamento dell'ordine,
   * "consenti rimborso". Restano bloccati quando il documento non e' piu' modificabile da questo utente.
   */
  protected readonly campi = signal<CampiAnnullamento>({ motivo: '', consentiRimborso: false });
  readonly modulo = form(this.campi, (c) => {
    disabled(c.motivo, () => this.motivoBloccato());
    disabled(c.consentiRimborso, () => this.motivoBloccato());
  });

  ngOnInit(): void {
    // prima del login la rotta protetta viene comunque disegnata: si aspetta l'utente
    if (!this.session.account()) return;
    const params = this.session.routeParams();
    this.idMissione.set(params['idMissione'] || undefined);
    this.validazione.set(params['validazione'] || undefined);
    void this.dateService.today().then((d) => {
      if (d) this.oggi.set(new Date(d.getFullYear(), d.getMonth(), d.getDate()));
    });
    const id = this.idMissione();
    if (id) this.carica(id);
  }

  // ---- nuovo annullamento ----

  onSpecial(special: boolean): void {
    this.special.set(special);
  }

  onScelta(scelta: SceltaUtenteLavoro): void {
    if (scelta.uo !== this.uoLavoro()) {
      this.uoLavoro.set(scelta.uo);
      this.utenteAbilitatoValidareUo.set(this.abilitatoValidare(scelta.uo ?? undefined, null));
    }
  }

  onUtente(account: AccountUtente | null): void {
    this.account.set(account);
    this.annullamento.set(null);
    this.elenco.set(null);
    this.modulo.motivo().reset('');
    this.session.storageSet('accountWork', account);
    if (!account) return;
    this.daAnnullare(account.login).subscribe((list) => this.elenco.set(list));
  }

  /** Scelta del documento da annullare: prepara l'annullamento nuovo con i dati del richiedente. */
  selezionaMissione(id: number | null): void {
    const m = this.elenco()?.find((x) => x.id === id);
    const account = this.account();
    this.modulo.motivo().reset('');
    if (!m || !account) {
      this.annullamento.set(null);
      return;
    }
    const oggi = this.oggi();
    const a: Record<string, unknown> = {
      ...datiRichiedente(account, this.proxy.buildUoRichiedenteSiglaFromUoSiper(account)),
      [this.campoIdMissione]: m.id,
      [this.campoMissione]: m,
      dataInserimento: oggi,
      anno: oggi.getFullYear(),
    };
    for (const campo of CAMPI_RICHIEDENTE) a[campo] = m[campo];
    this.annullamento.set(this.completaNuovo(a as A, m));
    this.caricato(this.annullamento()!);
  }

  /** Campi aggiuntivi del nuovo annullamento (es. modalita' di pagamento del rimborso). */
  protected completaNuovo(a: A, _m: M): A {
    return a;
  }

  // ---- annullamento esistente ----

  private carica(id: string): void {
    this.service.get<A>(this.tipo, id).subscribe((a) => {
      if (!a) return;
      const login = this.session.account()?.login;
      if (a.uid && a.uid !== login) {
        void this.proxy.getPerson(a.uid).then((p) => {
          this.account.set(p ?? null);
          this.session.storageSet('accountWork', p ?? null);
        });
      } else {
        this.account.set(this.session.account() ?? null);
        this.session.storageSet('accountWork', this.session.account());
      }
      this.imposta(a);
    });
  }

  protected imposta(a: A): void {
    const m = a[this.campoMissione] as M | undefined;
    const completo = { ...a, [this.campoIdMissione]: m?.id } as A;
    this.annullamento.set(completo);
    this.elenco.set(m ? [m] : []);
    this.campi.update((c) => ({ ...c, motivo: a.motivoAnnullamento ?? '' }));
    this.utenteAbilitatoValidareUo.set(this.abilitatoValidare(m?.uoSpesa, completo));
    this.caricato(completo);
  }

  // ---- azioni ----

  /** Valori del form riportati sul documento prima di salvarlo. */
  protected valori(): Partial<A> {
    return { motivoAnnullamento: this.campi().motivo } as Partial<A>;
  }

  salva(): void {
    const a = { ...this.annullamento()!, ...this.valori() } as A;
    if (this.esiste()) {
      this.esegui(this.service.modify(this.tipo, a), (saved) => {
        this.imposta(saved);
        this.ui.ok_message(`${this.nome()} modificato in bozza con successo`);
      });
    } else {
      this.esegui(this.service.add(this.tipo, a), (saved) => {
        this.ui.ok_message(`${this.nome()} salvato in bozza con successo`);
        // la pagina passa all'indirizzo dell'annullamento salvato
        sostituisciIndirizzo(`#/annullamento-${this.tipo}-missione/${saved.id}`);
      });
    }
  }

  elimina(): void {
    const m = this.missione();
    this.ui.confirmCRUD(
      `Confermi l'eliminazione dell'${this.nome()} Numero: ${m?.numero} del ${formatoData(m?.dataInserimento)}?`,
      () => this.esegui(this.service.delete(this.tipo, this.annullamento()!.id!), () => this.chiudi()),
    );
  }

  protected invia(daValidazione: 'N' | 'S' | 'R', messaggio: string): void {
    const a = { ...this.annullamento()!, ...this.valori() } as A;
    this.esegui(this.service.invia(this.tipo, a, daValidazione), () => {
      this.ui.ok_message(messaggio);
      this.chiudi();
    });
  }

  /** Dopo invio o eliminazione: si torna alla home. */
  chiudi(): void {
    location.hash = '#/';
  }

  /** Pulsante "Chiudi": schermata subito precedente. */
  chiudiPagina(): void {
    tornaIndietro();
  }

  linkStampa(id: number | undefined, endpoint: string): string {
    return `api/rest/public/${endpoint}?idMissione=${id}`;
  }

  protected abstract nome(): string;

  /** Chiamata con la barra "Operazione in corso"; gli errori applicativi li mostra l'interceptor. */
  protected esegui<T>(obs: Observable<T>, ok: (v: T) => void): void {
    this.session.setRootValue('salvataggio', true);
    obs.subscribe({
      next: (v) => {
        this.session.setRootValue('salvataggio', false);
        // salvataggio, invio o eliminazione riusciti: niente piu' da chiedere uscendo
        this.modifiche.salvate();
        ok(v);
      },
      error: (err) => {
        this.session.setRootValue('salvataggio', false);
        if (!isApplicationError(err)) this.ui.error("Errore durante l'operazione. Riprovare.");
      },
    });
  }

}

export function formatoData(d: string | Date | null | undefined): string {
  // il server manda la data di inserimento come "gg/mm/aaaa": new Date() la leggerebbe come mese/giorno
  return formattaData(d, 'dd/MM/yyyy') ?? '';
}

/** Corrispondenza tra UO della spesa e UO per cui l'utente speciale valida (codice SIPER senza punto). */
export function uoSpeciale(account: AccountUtente | undefined, uo: string | undefined) {
  if (!uo || !account?.uoForUsersSpecial) return undefined;
  const siper = uo.replace('.', '');
  return (account.uoForUsersSpecial as { codice_uo: string; ordine_da_validare?: string }[]).filter((u) => u.codice_uo === siper);
}

/** L'utente valida i documenti della UO: e' utente speciale della UO con ordine_da_validare = 'S'. */
export function validaPerUo(account: AccountUtente | undefined, uo: string | null | undefined): boolean {
  return !!uoSpeciale(account, uo ?? undefined)?.some((u) => u.ordine_da_validare === 'S');
}
