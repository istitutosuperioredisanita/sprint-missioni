import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { DateService } from '../../core/date/date-utils.service';
import { AccountUtente, Persona, UnitaOrganizzativa } from '../../core/modelli/modelli';
import { ProxyService } from '../../core/proxy/proxy.service';
import { MINIMO_CARATTERI_RICERCA, normalizzaTesto } from '../../core/proxy/testo';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { CAMPI } from '../campo';
import { IconaComponent } from '../icona/icona.component';
import { BarraAvanzamentoComponent } from '../caricamento/barra-avanzamento.component';

/** Attesa dopo l'ultima lettera scritta prima di cercare (ms). */
const ATTESA_RICERCA_MS = 300;
/** Persone che il server restituisce al massimo per ogni ricerca (30): se arrivano tutte, ce ne possono essere altre. */
const MAX_RISULTATI = 30;

/** Scelta da ripristinare tornando su un elenco (UO, dipendente e relativo account). */
export interface SceltaUtenteLavoro {
  uo: string | null;
  persone: Persona[];
  persona: Persona | null;
  account: AccountUtente | null;
}

/**
 * Scelta del dipendente su cui lavorare.
 * - Utente normale: emette subito il proprio account.
 * - Utente abilitato a operare per altre UO (account.uoForUsersSpecial): sceglie la UO e poi
 *   il dipendente, con ricerca per nome.
 *
 * Nelle anagrafiche il dipendente e' obbligatorio. Negli elenchi (personaFacoltativa) basta la UO:
 * si cerca su tutta la UO finche' non si sceglie un dipendente.
 *
 * I dipendenti della UO non si caricano tutti insieme (nelle UO grandi sono migliaia e il primo caricamento
 * impiega molti secondi): scelta la UO il campo e' subito disponibile e, dalla prima lettera, il server restituisce solo
 * le persone che corrispondono (al massimo 30). Intanto il server prepara l'elenco, cosi' la prima ricerca e' veloce.
 */
@Component({
  selector: 'app-utente-lavoro',
  imports: [IconaComponent, ...CAMPI, BarraAvanzamentoComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './utente-lavoro.component.html',
})
export class UtenteLavoroComponent implements OnInit {
  private readonly session = inject(SessioneAppService);
  private readonly proxy = inject(ProxyService);
  private readonly dateService = inject(DateService);

  /** Negli elenchi il dipendente non e' obbligatorio: basta la UO. */
  readonly personaFacoltativa = input(false);
  /** Scelta precedente da ripristinare (tornando su un elenco con "Chiudi"). */
  readonly ripristino = input<SceltaUtenteLavoro | null>(null);

  /** Dipendente scelto: null quando la scelta viene azzerata (o si lavora su tutta la UO). */
  readonly utente = output<AccountUtente | null>();
  /** Stato completo della scelta, a ogni cambiamento (per salvarlo e per l'export). */
  readonly scelta = output<SceltaUtenteLavoro>();
  /** True se l'utente lavora per altre UO: la ricerca va fatta solo dopo aver scelto la UO. */
  readonly special = output<boolean>();

  readonly uos = signal<UnitaOrganizzativa[]>([]);
  readonly uo = signal<string | null>(null);
  /** Persone gia' trovate o scelte: servono per ripristinare la scelta e per i nominativi dell'export. */
  readonly persone = signal<Persona[]>([]);
  readonly persona = signal<Persona | null>(null);
  /** Persone trovate dall'ultima ricerca (al massimo 30), mostrate nel menu. */
  readonly suggerimenti = signal<Persona[]>([]);
  /** Ricerca in corso (dopo l'attesa dell'ultima lettera, finche' il server non risponde). */
  readonly cercando = signal(false);
  /** Ricerca finita senza risultati. */
  readonly nessunRisultato = signal(false);
  /** Campo di ricerca del dipendente: testo scritto oppure, dopo la scelta nel menu, il dipendente scelto. */
  private readonly ricerca = signal<{ filtro: string | Persona }>({ filtro: '' });
  readonly filtro = computed(() => this.ricerca().filtro);
  /** Testo del campo: quello scritto o, scelto il dipendente, la sua descrizione. */
  protected readonly testoPersona = computed(() => this.descrizione(this.filtro()));

  private readonly destroyRef = inject(DestroyRef);
  private timerRicerca: ReturnType<typeof setTimeout> | undefined;
  /** Numero dell'ultima ricerca: una risposta vecchia (arrivata dopo una piu' recente) si scarta. */
  private numeroRicerca = 0;

  private account: AccountUtente | null = null;

  protected readonly MAX_RISULTATI = MAX_RISULTATI;

  readonly descrizione = (p: Persona | string | null): string =>
    p && typeof p === 'object' ? `${p.cognome} ${p.nome}${p.matricola ? ` (${p.matricola})` : ''}` : (p ?? '');

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => clearTimeout(this.timerRicerca));
    const account = this.session.account();
    if (!account) return;
    const special = account.uoForUsersSpecial;
    this.special.emit(!!special?.length);
    if (!special?.length) {
      this.account = account;
      this.utente.emit(account);
      this.emitScelta();
      return;
    }
    void this.dateService.today().then((today) => {
      if (!today) return;
      const uoRich = this.proxy.buildUoRichiedenteSiglaFromUoSiper(account);
      void this.proxy.getUos(today.getFullYear(), null, uoRich).then((result) => {
        const elements = result?.data?.elements;
        if (!elements) {
          this.special.emit(false);
          this.account = account;
          this.utente.emit(account);
          this.emitScelta();
          return;
        }
        const codici = special.map((s) => this.proxy.buildUoSiglaFromUoSiper(s.codice_uo));
        const uos = elements.filter((u) => codici.includes(u.cd_unita_organizzativa));
        this.uos.set(uos);
        const r = this.ripristino();
        if (r?.uo) {
          this.restore(r);
        } else if (uos.length === 1) {
          this.selectUo(uos[0].cd_unita_organizzativa);
        }
      });
    });
  }

  selectUo(uo: string | null): void {
    this.azzeraRicerca();
    this.uo.set(uo);
    this.persone.set([]);
    this.persona.set(null);
    this.ricerca.set({ filtro: '' });
    this.account = null;
    this.utente.emit(null);
    this.emitScelta();
    // il server prepara l'elenco della UO mentre si scrive: la prima ricerca non aspetta il caricamento da ACE
    if (uo) void this.proxy.precaricaPersone(uo);
  }

  /**
   * Testo scritto nel campo (evento 'input'). Negli elenchi, se viene cancellato a mano si torna a tutta la UO.
   * Dalla prima lettera parte la ricerca sul server, dopo una breve attesa dell'ultima lettera.
   */
  onTesto(testo: string): void {
    this.ricerca.set({ filtro: testo });
    if (this.personaFacoltativa() && testo === '' && this.persona()) this.clearPersona();
    this.azzeraRicerca();
    const uo = this.uo();
    if (!uo || normalizzaTesto(testo).length < MINIMO_CARATTERI_RICERCA) {
      this.suggerimenti.set([]);
      return;
    }
    const numero = this.numeroRicerca;
    this.cercando.set(true);
    this.timerRicerca = setTimeout(() => {
      void this.proxy
        .cercaPersone(uo, testo)
        .catch(() => [] as Persona[])
        .then((trovate) => {
          if (numero !== this.numeroRicerca) return; // nel frattempo si e' scritto altro
          this.suggerimenti.set(trovate);
          this.nessunRisultato.set(trovate.length === 0);
          this.cercando.set(false);
          this.ricordaPersone(trovate);
        });
    }, ATTESA_RICERCA_MS);
  }

  /** Annulla la ricerca in attesa o in corso (le risposte che arrivano dopo si scartano). */
  private azzeraRicerca(): void {
    clearTimeout(this.timerRicerca);
    this.numeroRicerca++;
    this.cercando.set(false);
    this.nessunRisultato.set(false);
  }

  /** Aggiunge alle persone note quelle trovate (senza doppioni). */
  private ricordaPersone(trovate: Persona[]): void {
    if (!trovate.length) return;
    const note = new Map(this.persone().map((p) => [p.uid, p] as const));
    trovate.forEach((p) => note.set(p.uid, p));
    this.persone.set([...note.values()]);
    this.emitScelta();
  }

  selectPersona(scelta: unknown): void {
    const persona = scelta as Persona;
    this.azzeraRicerca();
    this.persona.set(persona);
    this.ricerca.set({ filtro: persona });
    this.ricordaPersone([persona]);
    void this.proxy.getPerson(persona.uid).then((account) => {
      if (!account) return;
      this.account = account;
      this.utente.emit(account);
      this.emitScelta();
    });
  }

  clearPersona(): void {
    this.azzeraRicerca();
    this.suggerimenti.set([]);
    this.persona.set(null);
    this.ricerca.set({ filtro: '' });
    this.account = null;
    this.utente.emit(null);
    this.emitScelta();
  }

  private restore(r: SceltaUtenteLavoro): void {
    this.uo.set(r.uo);
    this.persone.set(r.persone ?? []);
    this.persona.set(r.persona);
    this.ricerca.set({ filtro: r.persona ?? '' });
    this.account = r.account;
    this.utente.emit(r.account);
    this.emitScelta();
  }

  private emitScelta(): void {
    this.scelta.emit({ uo: this.uo(), persone: this.persone(), persona: this.persona(), account: this.account });
  }
}
