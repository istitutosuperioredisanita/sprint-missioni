import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';

import { DateService } from '../../core/date/date-utils.service';
import { AccountUtente, Persona, UnitaOrganizzativa } from '../../core/modelli/modelli';
import { ProxyService } from '../../core/proxy/proxy.service';
import { MINIMO_CARATTERI_RICERCA, normalizzaTesto } from '../../core/proxy/testo';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';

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
  imports: [MatIconModule, FormField, MatAutocompleteModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatProgressBarModule, MatSelectModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (uos().length) {
      <div class="utente-lavoro">
        <mat-form-field subscriptSizing="dynamic">
          <mat-label>{{ 'missione.form.uo-userid-missione' | translate }}</mat-label>
          <mat-select [value]="uo()" (valueChange)="selectUo($event)" data-testid="uo">
            @for (u of uos(); track u.cd_unita_organizzativa) {
              <mat-option [value]="u.cd_unita_organizzativa">{{ u.cd_unita_organizzativa }} {{ u.ds_unita_organizzativa }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        @if (uo()) {
          <div class="utente-lavoro__persona">
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>{{ 'missione.form.userid-missione' | translate }}</mat-label>
              <input matInput data-testid="persona" [formField]="modulo.filtro" #campoPersona (input)="onTesto(campoPersona.value)" [matAutocomplete]="auto" autocomplete="off" />
              @if (personaFacoltativa() && persona()) {
                <button matIconSuffix mat-icon-button type="button" (click)="clearPersona()" [attr.aria-label]="'global.button.remove' | translate">
                  <mat-icon>close</mat-icon>
                </button>
              }
              @if (!persona() && !cercando()) {
                <mat-hint data-testid="suggerimento-persona">{{ 'missione.form.cerca-dipendente-suggerimento' | translate }}</mat-hint>
              }
              <mat-autocomplete #auto="matAutocomplete" [displayWith]="descrizione" (optionSelected)="selectPersona($event.option.value)">
                @for (p of suggerimenti(); track p.uid) {
                  <mat-option [value]="p">{{ descrizione(p) }}</mat-option>
                }
                @if (suggerimenti().length >= MAX_RISULTATI) {
                  <mat-option disabled class="utente-lavoro__altri" data-testid="altri-dipendenti">{{ 'missione.form.cerca-dipendente-altri' | translate }}</mat-option>
                }
                @if (nessunRisultato()) {
                  <mat-option disabled class="utente-lavoro__altri" data-testid="nessun-dipendente">{{ 'missione.form.cerca-dipendente-nessuno' | translate }}</mat-option>
                }
              </mat-autocomplete>
            </mat-form-field>
            @if (cercando()) {
              <div class="utente-lavoro__caricamento" data-testid="caricamento-persone">
                <span>{{ 'missione.form.cerca-dipendente-in-corso' | translate }}</span>
                <mat-progress-bar mode="indeterminate" />
              </div>
            }
          </div>
        }
      </div>
    }
  `,
  styles: `
    .utente-lavoro {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .utente-lavoro__persona {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .utente-lavoro__caricamento {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 13px;
      color: rgba(0, 0, 0, 0.6);
    }
    .utente-lavoro__altri {
      font-style: italic;
      font-size: 12px;
    }
  `,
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
  protected readonly modulo = form(this.ricerca);
  readonly filtro = computed(() => this.ricerca().filtro);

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
    this.run(this.dateService.today(), (today) => {
      if (!today) return;
      const uoRich = this.proxy.buildUoRichiedenteSiglaFromUoSiper(account);
      this.run(this.proxy.getUos(today.getFullYear(), null, uoRich), (result) => {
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
      this.run(
        this.proxy.cercaPersone(uo, testo).catch(() => [] as Persona[]),
        (trovate) => {
          if (numero !== this.numeroRicerca) return; // nel frattempo si e' scritto altro
          this.suggerimenti.set(trovate);
          this.nessunRisultato.set(trovate.length === 0);
          this.cercando.set(false);
          this.ricordaPersone(trovate);
        },
      );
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

  selectPersona(persona: Persona): void {
    this.azzeraRicerca();
    this.persona.set(persona);
    this.ricordaPersone([persona]);
    this.run(this.proxy.getPerson(persona.uid), (account) => {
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

  /** Le callback delle promesse rientrano nella zona di Angular per aggiornare i signal. */
  private run<T>(promise: PromiseLike<T>, done: (value: T) => void): void {
    promise.then((value) => done(value));
  }
}
