import { Injectable, signal } from '@angular/core';

/** UO per cui l'utente puo' operare per conto di altri (uoForUsersSpecial). */
export interface UoUtenteSpeciale {
  codice_uo: string;
  rendi_definitivo?: string;
  [altro: string]: unknown;
}

/**
 * Utente collegato, con i suoi valori predefiniti. L'oggetto e' unico: create() e invalidate() lo modificano sul posto e lo stesso
 * oggetto e' salvato come 'account' nello stato dell'applicazione e nella sessione del browser.
 */
@Injectable({ providedIn: 'root' })
export class SessioneService {
  [campo: string]: unknown;

  login: string | null = null;
  matricola: string | null | undefined = null;
  firstName: string | null = null;
  lastName: string | null = null;
  email: string | null | undefined = null;
  userRoles: string[] | null | undefined = null;
  comune_nascita: unknown = null;
  data_nascita: unknown = null;
  comune_residenza: unknown = null;
  indirizzo_residenza: unknown = null;
  num_civico_residenza: unknown = null;
  indirizzo_completo_residenza: unknown = null;
  cap_residenza: unknown = null;
  provincia_residenza: unknown = null;
  codice_fiscale: unknown = null;
  profilo: string | null | undefined = null;
  struttura_appartenenza: unknown = null;
  codice_sede: unknown = null;
  codice_uo: unknown = null;
  livello: unknown = null;
  allUoForUsersSpecial: unknown = null;
  uoForUsersSpecial: UoUtenteSpeciale[] | null | undefined = null;
  isAccountLDAP: unknown = null;
  abilitatoRendereDefinitivo: boolean | null = null;

  /** Cresce a ogni create/invalidate: la shell lo usa per ricalcolare il menu (non e' salvato). */
  readonly #versione = signal(0);
  get versione(): number {
    return this.#versione();
  }

  create(
    login: string,
    matricola?: string | null,
    firstName?: string | null,
    lastName?: string | null,
    email?: string | null,
    userRoles?: string[] | null,
    allUoForUsersSpecial?: unknown,
    uoForUsersSpecial?: UoUtenteSpeciale[] | null,
    isAccountLDAP?: unknown,
    codice_fiscale?: unknown,
    comune_nascita?: unknown,
    data_nascita?: unknown,
    comune_residenza?: unknown,
    indirizzo_residenza?: unknown,
    num_civico_residenza?: unknown,
    cap_residenza?: unknown,
    provincia_residenza?: unknown,
    profilo?: string | null,
    struttura_appartenenza?: unknown,
    codice_sede?: unknown,
    codice_uo?: unknown,
    livello?: unknown,
  ): void {
    this.login = login;
    this.matricola = matricola;
    this.firstName = firstName ? firstName : 'NOME';
    this.lastName = lastName ? lastName : 'COGNOME';
    this.email = email;
    this.userRoles = userRoles;
    this.comune_nascita = comune_nascita;
    this.data_nascita = data_nascita;
    this.comune_residenza = comune_residenza;

    this.indirizzo_residenza = indirizzo_residenza;
    this.num_civico_residenza = num_civico_residenza;
    if (this.num_civico_residenza) {
      this.indirizzo_completo_residenza = this.indirizzo_residenza + ' ' + this.num_civico_residenza;
    } else if (this.indirizzo_residenza) {
      this.indirizzo_completo_residenza = this.indirizzo_residenza;
    } else {
      this.indirizzo_completo_residenza = null;
    }
    this.cap_residenza = cap_residenza;
    this.provincia_residenza = provincia_residenza;
    this.codice_fiscale = codice_fiscale;
    if (profilo) {
      this.profilo = profilo.trim();
    }
    this.codice_uo = codice_uo ? codice_uo : 'ZZZZZZ';
    this.struttura_appartenenza = struttura_appartenenza ? struttura_appartenenza : 'ZZZ.ZZZ';
    this.codice_sede = codice_sede;
    this.livello = livello;
    this.allUoForUsersSpecial = allUoForUsersSpecial;
    this.uoForUsersSpecial = uoForUsersSpecial;
    this.abilitatoRendereDefinitivo = null;
    if (uoForUsersSpecial) {
      for (const uo of uoForUsersSpecial) {
        if (uo.rendi_definitivo === 'S') {
          this.abilitatoRendereDefinitivo = true;
        }
      }
    }
    this.isAccountLDAP = isAccountLDAP;
    this.#versione.update((v) => v + 1);
  }

  invalidate(): void {
    this.login = null;
    this.matricola = null;
    this.firstName = null;
    this.lastName = null;
    this.email = null;
    this.userRoles = null;
    this.comune_nascita = null;
    this.data_nascita = null;
    this.comune_residenza = null;
    this.indirizzo_residenza = null;
    this.num_civico_residenza = null;
    this.indirizzo_completo_residenza = null;
    this.cap_residenza = null;
    this.provincia_residenza = null;
    this.codice_fiscale = null;
    this.profilo = null;
    this.struttura_appartenenza = null;
    this.codice_sede = null;
    this.codice_uo = null;
    this.livello = null;
    this.allUoForUsersSpecial = null;
    this.uoForUsersSpecial = null;
    this.isAccountLDAP = null;
    this.abilitatoRendereDefinitivo = null;
    this.#versione.update((v) => v + 1);
  }
}
