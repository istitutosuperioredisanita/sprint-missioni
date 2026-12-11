import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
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
import { SessioneAppService } from '../../core/sessione/sessione-app.service';

const MAX_SUGGERIMENTI = 100;

/** Testo per la ricerca: minuscolo e senza accenti. */
function normalizza(testo: string): string {
  return testo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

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
          <mat-select [value]="uo()" (valueChange)="selectUo($event)" [disabled]="loadingPersone()" data-testid="uo">
            @for (u of uos(); track u.cd_unita_organizzativa) {
              <mat-option [value]="u.cd_unita_organizzativa">{{ u.cd_unita_organizzativa }} {{ u.ds_unita_organizzativa }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        @if (loadingPersone()) {
          <div class="utente-lavoro__caricamento" data-testid="caricamento-persone">
            <span>Caricamento dei dipendenti della UO…</span>
            <mat-progress-bar mode="indeterminate" />
          </div>
        }
        @if (persone().length) {
          <mat-form-field subscriptSizing="dynamic">
            <mat-label>{{ 'missione.form.userid-missione' | translate }}</mat-label>
            <input matInput data-testid="persona" [formField]="modulo.filtro" #campoPersona (input)="onTesto(campoPersona.value)" [matAutocomplete]="auto" />
            @if (personaFacoltativa() && persona()) {
              <button matIconSuffix mat-icon-button type="button" (click)="clearPersona()" [attr.aria-label]="'global.button.remove' | translate">
                <mat-icon>close</mat-icon>
              </button>
            }
            <mat-autocomplete #auto="matAutocomplete" [displayWith]="descrizione" (optionSelected)="selectPersona($event.option.value)">
              @for (p of personeMostrate(); track p.uid) {
                <mat-option [value]="p">{{ descrizione(p) }}</mat-option>
              }
              @if (personeFiltrate().length > personeMostrate().length) {
                <mat-option disabled class="utente-lavoro__altri" data-testid="altri-dipendenti">
                  Altri {{ personeFiltrate().length - personeMostrate().length }} dipendenti: continua a scrivere per restringere la ricerca
                </mat-option>
              }
            </mat-autocomplete>
          </mat-form-field>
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
    .utente-lavoro__caricamento {
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 6px;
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
  readonly persone = signal<Persona[]>([]);
  readonly persona = signal<Persona | null>(null);
  readonly loadingPersone = signal(false);
  /** Campo di ricerca del dipendente: testo scritto oppure, dopo la scelta nel menu, il dipendente scelto. */
  private readonly ricerca = signal<{ filtro: string | Persona }>({ filtro: '' });
  protected readonly modulo = form(this.ricerca);
  readonly filtro = computed(() => this.ricerca().filtro);
  /** Testo di ricerca di ogni dipendente, calcolato una volta per elenco (minuscolo, senza accenti). */
  private readonly indice = computed(() => this.persone().map((p) => ({ p, testo: normalizza(this.descrizione(p)) })));
  /** Dipendenti che contengono tutte le parole scritte, in qualsiasi ordine ("mario rossi" trova "Rossi Mario"). */
  readonly personeFiltrate = computed(() => {
    const f = this.filtro();
    const parole = normalizza(typeof f === 'string' ? f : '').split(/\s+/).filter(Boolean);
    const indice = this.indice();
    return parole.length ? indice.filter((x) => parole.every((w) => x.testo.includes(w))).map((x) => x.p) : indice.map((x) => x.p);
  });
  /** Suggerimenti mostrati: al massimo MAX_SUGGERIMENTI, per non rallentare il menu con UO molto grandi. */
  readonly personeMostrate = computed(() => this.personeFiltrate().slice(0, MAX_SUGGERIMENTI));

  private account: AccountUtente | null = null;

  readonly descrizione = (p: Persona | string | null): string =>
    p && typeof p === 'object' ? `${p.cognome} ${p.nome}${p.matricola ? ` (${p.matricola})` : ''}` : (p ?? '');

  ngOnInit(): void {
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
    this.uo.set(uo);
    this.persone.set([]);
    this.persona.set(null);
    this.ricerca.set({ filtro: '' });
    this.account = null;
    this.utente.emit(null);
    this.emitScelta();
    if (!uo) return;
    this.loadingPersone.set(true);
    this.run(this.proxy.getPersons(uo), (persone) => {
      this.persone.set(persone ?? []);
      this.loadingPersone.set(false);
      this.emitScelta();
    });
  }

  /** Testo scritto nel campo (evento 'input'): se viene cancellato a mano, negli elenchi si torna a tutta la UO. */
  onTesto(testo: string): void {
    if (this.personaFacoltativa() && testo === '' && this.persona()) this.clearPersona();
  }

  selectPersona(persona: Persona): void {
    this.persona.set(persona);
    this.run(this.proxy.getPerson(persona.uid), (account) => {
      if (!account) return;
      this.account = account;
      this.utente.emit(account);
      this.emitScelta();
    });
  }

  clearPersona(): void {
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
