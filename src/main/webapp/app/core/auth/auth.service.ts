import { HttpClient, HttpContext, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';

import { COSTANTI } from '../costanti/costanti';
import { DateUtils } from '../date/date-utils.service';
import { PersonaSiper, ProxyService, TerzoPerCompenso } from '../proxy/proxy.service';
import { SessioneService } from '../sessione/sessione.service';
import { SessionStorageService } from '../sessione/session-storage.service';
import { StatoAppService } from '../sessione/stato-app.service';
import { UiService } from '../ui/ui.service';
import { AccessTokenService, RispostaOAuth } from './access-token.service';
import { IGNORA_AUTH_MODULE, RICHIESTA_AUTH } from './interceptors';
import { EventiAuthService } from './eventi-auth.service';
import { caricaMenuSsoCnr } from './menu-sso-cnr';

/** Profilo dell'applicazione (api/profile/info): con Keycloak attivo il login passa dal SSO. */
export interface ProfiloApp {
  keycloakEnabled?: boolean;
  activeProfiles?: string[];
}

/** Utente restituito da api/current-account (LDAP/SIPER o Keycloak). */
export type UtenteServer = PersonaSiper & {
  // campi di Keycloak e del login locale, oltre a quelli di SIPER
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  roles?: string[] | null;
  // altri dati come arrivano dal server (LDAP, SIGLA, Keycloak): struttura variabile
  [campo: string]: unknown;
};

/** Credenziali della form di accesso o utente gia' autenticato dal SSO. */
export type ParametroLogin = { username: string; password: string } | { user: { uid?: string; [altro: string]: unknown } };


/**
 * Accesso, verifica della sessione e uscita, con i listener degli eventi di autenticazione.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly session = inject(SessioneService);
  private readonly storage = inject(SessionStorageService);
  private readonly stato = inject(StatoAppService);
  private readonly accessToken = inject(AccessTokenService);
  private readonly eventi = inject(EventiAuthService);
  private readonly proxy = inject(ProxyService);
  private readonly dateUtils = inject(DateUtils);
  private readonly ui = inject(UiService);

  /** Data di avvio del servizio. */
  private readonly today = new Date();
  private avviato = false;

  /** Listener degli eventi di autenticazione. */
  avvia(): void {
    if (this.avviato) {
      return;
    }
    this.avviato = true;
    this.stato.set('authenticated', false);

    // login confermato: dalla pagina di login si torna alla pagina richiesta (parametro redirect) o alla home
    this.eventi.on('event:auth-loginConfirmed', () => {
      this.stato.set('authenticated', true);
      if (percorsoCorrente() === '/login') {
        const search = parametriCorrenti();
        if (search['redirect'] !== undefined) {
          const redirect = search['redirect'];
          delete search['redirect'];
          this.vaiA(redirect, search);
        } else {
          this.vaiA('/', search);
        }
      }
    },
    );

    // 401 dal server o sessione assente: si va al login ricordando la pagina
    this.eventi.on('event:auth-loginRequired', () => {
      this.session.invalidate();
      this.stato.set('authenticated', false);
      const path = percorsoCorrente();
      if (path !== '' && path !== '/register' && path !== '/activate' && path !== '/login') {
        this.stato.set('salvataggio', false);
        this.vaiA('/login', { ...parametriCorrenti(), redirect: path });
      }
    },
    );

    // 403: pagina di errore
    this.eventi.on('event:auth-notAuthorized', () => {
      this.stato.set('errorMessage', 'errors.403');
      this.vaiA('/error', parametriCorrenti());
    },
    );

    // uscita dell'utente
    this.eventi.on('event:auth-loginCancelled', () => this.vaiA('/', parametriCorrenti(), false));
  }

  /** Cambio di rotta: verifica la sessione per i ruoli della pagina, tranne che per il logout. */
  cambioRotta(authorizedRoles: string[]): void {
    if (!location.href.endsWith('logout')) {
      this.valid(authorizedRoles);
    }
  }

  profileInfo(): Promise<ProfiloApp> {
    return this.richiesta(this.http.get<ProfiloApp>('api/profile/info', { context: contesto() }));
  }

  /** api/current-account (servizi Account e AccountLDAP): risolve solo se la chiamata riesce. */
  currentAccount(): Promise<UtenteServer> {
    return this.richiesta(this.http.get<UtenteServer>('api/current-account', { context: contesto() }));
  }

  login(param: ParametroLogin): void {
    this.stato.set('isUserNotKeycloak', false);
    this.stato.set('isUserKeycloak', false);
    this.profileInfo().then((profile) => {
      if (profile.keycloakEnabled) {
        this.stato.set('isUserKeycloak', true);
      } else {
        this.stato.set('isUserNotKeycloak', true);
      }
      if (!this.stato.get('isUserKeycloak')) {
        if (param && 'username' in param && param.username) {
          const data =
            'username=' + param.username.toLowerCase() + '&password=' + param.password +
            '&grant_type=password&scope=read%20write&client_secret=mySecretOAuthSecret&client_id=sprintapp';
          this.http
            .post<RispostaOAuth>('oauth/token', data, {
              headers: new HttpHeaders({ 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }),
              context: contesto(true),
            })
            .subscribe({
              next: (risposta) => {
                this.accessToken.set(risposta);
                this.stato.set('salvataggio', true);
                this.currentAccount().then((utente) => {
                  this.stato.set('salvataggio', false);
                  this.gestioneUtente(utente, false);
                });
              },
              error: (httpResponse: { error?: unknown }) => {
                this.stato.set('authenticated', false);
                this.stato.set('authenticationError', true);
                this.session.invalidate();
                this.accessToken.remove(false);
                this.eventi.broadcast('event:auth-loginRequired', httpResponse.error);
              },
            });
        }
      } else {
        this.gestioneUtente((param as { user: UtenteServer }).user, true);
      }
    });
  }

  valid(authorizedRoles: string[]): void {
    // accesso con utente e password: il token e' nel cookie HttpOnly, qui si sa solo se c'e' e quando scade
    const conPassword = this.accessToken.attivo();
    // con l'utente gia' collegato la rilettura dell'account e' in background: non accende l'indicatore globale
    // "Operazione in corso", che altrimenti chiuderebbe in anticipo quello dell'operazione avviata dall'utente
    const primoPiano = !this.session.login;
    const segnala = (inCorso: boolean) => {
      if (primoPiano) this.stato.set('salvataggio', inCorso);
    };

    this.http.get('protected/authentication_check.gif', { responseType: 'blob', context: contesto(true) }).subscribe({
      next: () => {
        if (!this.session.login || conPassword) {
          if (!conPassword || this.accessToken.expired()) {
            this.eventi.broadcast('event:auth-loginRequired');
            return;
          }
          segnala(true);
          this.stato.set('isUserNotKeycloak', false);
          this.stato.set('isUserKeycloak', false);
          this.profileInfo().then((profile) => {
            if (profile.keycloakEnabled) {
              this.stato.set('isUserKeycloak', true);
            } else {
              this.stato.set('isUserNotKeycloak', true);
            }
            this.currentAccount().then((data) => {
              segnala(false);
              if (!data['struttura_appartenenza'] && data.uid != COSTANTI.UTENTE_SPECIALE && !data['profilo']) {
                segnala(true);
                this.currentAccount().then((data) => {
                  segnala(false);
                  const nome = data['firstName'] ? data['firstName'] : data['nome'];
                  const cognome = data['lastName'] ? data['lastName'] : data['cognome'];
                  this.session.create(data.uid, null, nome, cognome, data['email'], data['roles'], null, null, null, data['codice_fiscale']);
                  this.salvaAccount();
                  this.confermaOppureNonAutorizzato(authorizedRoles);
                });
              } else {
                let comune_residenza: unknown = null;
                if (data.uid == COSTANTI.UTENTE_SPECIALE) {
                  this.session.create(data.uid, null, data['nome'], data['cognome'], data['email_comunicazioni'], data['roles'], data['allUoForUsersSpecial'], data['uoForUsersSpecial'], true);
                  this.salvaAccount();
                  this.confermaOppureNonAutorizzato(authorizedRoles);
                } else {
                  // senza codice fiscale recuperoDatiTerzo non restituisce una promessa
                  this.recuperoDatiTerzo(data)!.then((result) => {
                    if (data['struttura_appartenenza'] || data['sigla_sede']) {
                      const sede = data['struttura_appartenenza'] ? data['struttura_appartenenza'] : data['sigla_sede'];
                      if (data['comune_residenza']) {
                        comune_residenza = data['comune_residenza'];
                        if (result && data['matricola'] && result.ti_dipendente_altro == 'D' && this.inServizio(data)) {
                          this.creaSessione(data, data.uid, data['matricola'], comune_residenza, data['profilo'], sede, data['livello_profilo']);
                        } else {
                          // eslint-disable-next-line no-useless-assignment -- dichiarazioni iniziali dei valori
                          let matr = null;
                          // eslint-disable-next-line no-useless-assignment
                          let profilo = null;
                          if (result && result.ti_dipendente_altro == 'A') {
                            matr = '';
                            comune_residenza = result.ds_comune_fiscale;
                            profilo = result.ds_tipo_rapporto;
                          } else {
                            matr = data['matricola'];
                            profilo = data['profilo'];
                          }
                          this.creaSessione(data, data.uid, matr, comune_residenza, profilo, sede, null);
                        }
                      } else {
                        (this.recuperoResidenza(data) as Promise<unknown>).then((result) => {
                          comune_residenza = result;
                          this.creaSessione(data, data.uid, data['matricola'], comune_residenza, data['profilo'], sede, data['livello_profilo']);
                        });
                      }
                    } else {
                      this.session.create(data.uid, null, data['nome'], data['cognome'], data['email_comunicazioni'], ['ROLE_USER'], data['allUoForUsersSpecial'], data['uoForUsersSpecial'], true);
                    }
                    this.salvaAccount();

                    if (!this.isAuthorized(authorizedRoles) && (!conPassword || this.accessToken.expired())) {
                      this.eventi.broadcast('event:auth-notAuthorized');
                    } else {
                      this.eventi.broadcast('event:auth-loginConfirmed');
                    }
                  });
                }
              }
            });
          });
        } else {
          this.confermaOppureNonAutorizzato(authorizedRoles);
        }
      },
      error: (httpResponse: { error?: unknown }) => {
        if (!this.isAuthorized(authorizedRoles)) {
          this.eventi.broadcast('event:auth-loginRequired', httpResponse.error);
        }
      },
    });
  }

  isAuthorized(authorizedRoles: string | string[]): boolean {
    if (!Array.isArray(authorizedRoles)) {
      if (authorizedRoles == '*') {
        return true;
      }
      authorizedRoles = [authorizedRoles];
    }
    let isAuthorized = false;
    authorizedRoles.forEach((authorizedRole) => {
      const authorized = !!this.session.login && (this.session.userRoles ?? []).indexOf(authorizedRole) !== -1;
      if (authorized || authorizedRole == '*') {
        isAuthorized = true;
      }
    });
    return isAuthorized;
  }

  isAuthorizedApp(): boolean {
    return !!(this.session.login && this.session.userRoles && this.session.userRoles.length > 0);
  }

  logout(): void {
    this.stato.set('authenticationError', false);
    this.stato.set('authenticated', false);
    this.stato.set('account', null);
    this.storage.set('account', null);
    if (this.accessToken.attivo()) {
      // il backend cancella il cookie con il token (POST api/logout)
      this.accessToken.remove();
    } else {
      location.href = '/sso/logout';
    }
    this.session.invalidate();
    svuotaCacheElenchi();
    this.eventi.loginCancelled();
  }

  // ---- funzioni interne ----

  private confermaOppureNonAutorizzato(authorizedRoles: string[]): void {
    if (!this.isAuthorized(authorizedRoles)) {
      this.eventi.broadcast('event:auth-notAuthorized');
    } else {
      this.eventi.broadcast('event:auth-loginConfirmed');
    }
  }

  /** L'account dello stato globale e quello della sessione del browser sono lo stesso oggetto Session. */
  private salvaAccount(): void {
    this.stato.set('account', this.session);
    this.storage.set('account', this.session);
  }

  private inServizio(utente: UtenteServer): boolean {
    return (
      (!!utente['data_cessazione'] && (this.dateUtils.convertDateTimeFromServer(utente['data_cessazione']) as Date) >= this.today) ||
      !utente['data_cessazione']
    );
  }

  /** Session.create con i dati completi dell'utente (residenza, profilo, sede...). */
  private creaSessione(u: UtenteServer, login: string, matricola: string | null | undefined, comune_residenza: unknown, profilo: string | null | undefined, sede: unknown, livello: unknown): void {
    this.session.create(
      login, matricola, u['nome'], u['cognome'], u['email_comunicazioni'], u['roles'],
      u['allUoForUsersSpecial'], u['uoForUsersSpecial'], true,
      u['codice_fiscale'], u['comune_nascita'], u['data_nascita'], comune_residenza, u['indirizzo_residenza'],
      u['num_civico_residenza'], u['cap_residenza'], u['provincia_residenza'],
      profilo, sede, u['codice_sede'], u['codice_uo'], livello,
    );
  }

  private recuperoResidenza(data: UtenteServer): unknown {
    if (data['comune_residenza']) {
      return data['comune_residenza'];
    }
    if (data['codice_fiscale']) {
      const today = new Date();
      return this.soloSuccesso(this.proxy.getTerzoPerCompenso(data['codice_fiscale'], today, today), (result) => {
        if (result && result.data && result.data.elements && result.data.elements.length > 0) {
          return (result.data.elements[0] as TerzoPerCompenso).ds_comune_fiscale;
        }
        return null;
      });
    }
    return null;
  }

  private recuperoDatiTerzo(data: UtenteServer): Promise<TerzoPerCompenso | null> | null {
    if (data['codice_fiscale']) {
      return this.soloSuccesso(this.proxy.getTerzoPerCompenso(data['codice_fiscale'], this.today, this.today), (result) => {
        if (result && result.data && result.data.elements && result.data.elements.length > 0) {
          return result.data.elements[0] as TerzoPerCompenso;
        }
        this.ui.error('Errore recupero dati per il codice fiscale ' + data['codice_fiscale']);
        return null;
      });
    }
    return null;
  }

  /**
   * Pulsanti "app" e "utente" del menu SSO del CNR, solo con l'accesso Keycloak. jQuery, Bootstrap e lo script del
   * CNR si scaricano qui, la prima volta che servono. Se non si caricano l'accesso prosegue senza i pulsanti.
   */
  private menuSso(isFromKeycloak: boolean): void {
    if (!isFromKeycloak) return;
    caricaMenuSsoCnr().then(
      (sso) => {
        const targetElement = '#navbar-collapse > ul';
        const account = this.storage.get<{ login: string; firstName: string; lastName: string }>('account')!;
        sso.createAppsMenuAndButton(targetElement, { placement: 'right' });
        sso.createUserMenuAndButton(targetElement, {
          placement: 'right',
          login: account.login,
          name: account.firstName + ' ' + account.lastName,
          logoutCallback: () => {
            location.href = '/sso/logout';
          },
        });
      },
      (errore: unknown) => console.warn('Menu SSO del CNR non disponibile', errore),
    );
  }

  private gestioneUtente(utente: UtenteServer, isFromKeycloak: boolean): void {
    if (utente['struttura_appartenenza'] || utente.uid == COSTANTI.UTENTE_SPECIALE || utente['profilo']) {
      let comune_residenza: unknown = null;
      if (utente.uid.toLowerCase() == COSTANTI.UTENTE_SPECIALE) {
        this.session.create(utente.uid.toLowerCase(), null, utente['nome'], utente['cognome'], utente['email_comunicazioni'], utente['roles'], utente['allUoForUsersSpecial'], utente['uoForUsersSpecial'], true);
        this.salvaAccount();
        this.eventi.loginConfirmed(utente);
        this.menuSso(isFromKeycloak);
      } else {
        // senza codice fiscale recuperoDatiTerzo non restituisce una promessa
        this.recuperoDatiTerzo(utente)!.then((result) => {
          const login = utente.uid.toLowerCase();
          if (utente['struttura_appartenenza'] || utente['sigla_sede']) {
            const sede = utente['struttura_appartenenza'] ? utente['struttura_appartenenza'] : utente['sigla_sede'];
            if (utente['comune_residenza']) {
              comune_residenza = utente['comune_residenza'];
              if (result && utente['matricola'] && result.ti_dipendente_altro == 'D' && this.inServizio(utente)) {
                this.creaSessione(utente, login, utente['matricola'], comune_residenza, utente['profilo'], sede, utente['livello_profilo']);
                this.salvaAccount();
                this.menuSso(isFromKeycloak);
              } else {
                // eslint-disable-next-line no-useless-assignment -- dichiarazioni iniziali dei valori
                let matr = null;
                // eslint-disable-next-line no-useless-assignment
                let profilo = null;
                if (result && result.ti_dipendente_altro == 'A') {
                  matr = '';
                  comune_residenza = result.ds_comune_fiscale;
                  profilo = result.ds_tipo_rapporto ?? null;
                } else {
                  matr = utente['matricola'];
                  profilo = utente['profilo'];
                }
                this.creaSessione(utente, login, matr, comune_residenza, profilo, sede, null);
                this.salvaAccount();
                this.menuSso(isFromKeycloak);
              }
            } else {
              (this.recuperoResidenza(utente) as Promise<unknown>).then((result) => {
                comune_residenza = result;
                this.creaSessione(utente, login, utente['matricola'], comune_residenza, utente['profilo'], sede, utente['livello_profilo']);
                this.salvaAccount();
                this.menuSso(isFromKeycloak);
              });
            }
          } else {
            if (isFromKeycloak) {
              // 'sede' non e' valorizzata in questo ramo
              this.creaSessione(utente, login, null, comune_residenza, utente['profilo'], undefined, utente['livello_profilo']);
            } else {
              this.session.create(login, null, utente['nome'], utente['cognome'], utente['email_comunicazioni'], ['ROLE_USER'], utente['allUoForUsersSpecial'], utente['uoForUsersSpecial'], true, utente['codice_fiscale']);
            }
            this.salvaAccount();
            this.menuSso(isFromKeycloak);
          }
          this.eventi.loginConfirmed(utente);
        });
      }
    } else {
      this.stato.set('salvataggio', true);
      this.currentAccount().then((data) => {
        this.stato.set('salvataggio', false);
        if (isFromKeycloak) {
          this.session.create(data.uid, null, data['nome'], data['cognome'], data['email_comunicazioni'], data['roles']);
        } else {
          this.session.create(data.uid, null, data['firstName'], data['lastName'], data['email'], data['roles'], null, null, null, data['codice_fiscale']);
        }
        this.salvaAccount();
        this.menuSso(isFromKeycloak);
        this.eventi.loginConfirmed(data);
        if (isFromKeycloak) {
          this.vaiA('/error', parametriCorrenti());
        }
      });
    }
  }

  /**
   * Promessa che si risolve con il valore della chiamata e non si risolve mai in caso di errore
   * (senza avvisi in console): il codice che segue parte solo se la chiamata riesce.
   */
  private richiesta<T>(osservabile: import('rxjs').Observable<T>): Promise<T> {
    return new Promise<T>((resolve) => osservabile.subscribe({ next: resolve, error: () => undefined }));
  }

  private soloSuccesso<T, R>(promessa: PromiseLike<T>, fn: (valore: T) => R): Promise<R> {
    return new Promise<R>((resolve) => promessa.then((valore) => resolve(fn(valore)), () => undefined));
  }

  /** Cambio di pagina sostituendo la voce della cronologia. */
  private vaiA(path: string, queryParams: Record<string, string>, replaceUrl = true): void {
    const albero = this.router.parseUrl(path || '/');
    albero.queryParams = queryParams;
    void this.router.navigateByUrl(albero, { replaceUrl });
  }
}

/** Contesto delle richieste dell'autenticazione (ignoraAuthModule: 401 e 403 gestiti da chi chiama). */
function contesto(ignoraAuthModule = false): HttpContext {
  return new HttpContext().set(RICHIESTA_AUTH, true).set(IGNORA_AUTH_MODULE, ignoraAuthModule);
}

/** Percorso della pagina corrente letto dall'URL (#/percorso?parametri), decodificato. */
export function percorsoCorrente(): string {
  const hash = location.hash.replace(/^#/, '');
  const path = hash.split('?')[0].split('#')[0];
  try {
    return path === '' ? '/' : decodeURIComponent(path);
  } catch {
    return path;
  }
}

/** Parametri della query della pagina corrente (#/percorso?a=1). */
export function parametriCorrenti(): Record<string, string> {
  const hash = location.hash.replace(/^#/, '');
  const query = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1).split('#')[0] : '';
  const parametri: Record<string, string> = {};
  new URLSearchParams(query).forEach((valore, chiave) => (parametri[chiave] = valore));
  return parametri;
}

/** All'uscita si tolgono dalla sessione del browser gli elenchi dei dipendenti salvati da ProxyService. */
function svuotaCacheElenchi(): void {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const chiave = sessionStorage.key(i);
      if (chiave?.startsWith('missioni-cache-persone|')) sessionStorage.removeItem(chiave);
    }
  } catch {
    // sessione del browser non disponibile
  }
}
