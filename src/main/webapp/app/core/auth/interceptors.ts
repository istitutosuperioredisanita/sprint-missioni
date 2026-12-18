import { HttpInterceptorFn, HttpContextToken, HttpErrorResponse } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { EventiAuthService } from './eventi-auth.service';
import { StatoAppService } from '../sessione/stato-app.service';

/** Intestazione che il backend chiede, insieme al cookie del login, per le chiamate che modificano dati (JWTFilter). */
export const INTESTAZIONE_APPLICAZIONE = 'X-Requested-With';

/**
 * Marca le chiamate verso il backend dell'applicazione con X-Requested-With: XMLHttpRequest.
 * Il token non passa di qui: e' nel cookie HttpOnly del login, che il browser manda da solo. Per le richieste che
 * modificano dati (POST, PUT, DELETE) il backend accetta il cookie solo con questa intestazione, che un altro sito non
 * puo' aggiungere a una richiesta verso Missioni (protezione CSRF, oltre a SameSite=Strict).
 * Le URL assolute verso altri host non vengono toccate.
 */
export const authTokenInterceptor: HttpInterceptorFn = (req, next) => {
  const isAppBackend = !/^https?:\/\//i.test(req.url) || req.url.startsWith(window.location.origin);
  if (!isAppBackend || req.headers.has(INTESTAZIONE_APPLICAZIONE)) {
    return next(req);
  }
  return next(req.clone({ setHeaders: { [INTESTAZIONE_APPLICAZIONE]: 'XMLHttpRequest' } }));
};

/** Richiesta dell'autenticazione: un errore spegne la barra "Operazione in corso". */
export const RICHIESTA_AUTH = new HttpContextToken<boolean>(() => false);
/** Opzione ignoreAuthModule: 401 e 403 non sono gestiti qui (li gestisce chi chiama). */
export const IGNORA_AUTH_MODULE = new HttpContextToken<boolean>(() => false);

/**
 * Gestione di 401 e 403 per le richieste dell'autenticazione, come l'interceptor di http-auth-interceptor:
 * - 401: con Keycloak si salva la pagina in KC_REDIRECT e si va al login SSO; la richiesta resta in attesa del
 *   login e parte l'evento 'event:auth-loginRequired';
 * - 403: con il login locale si torna alla form di accesso, altrimenti 'event:auth-notAuthorized'.
 */
export const authModuleInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.context.get(RICHIESTA_AUTH)) {
    return next(req);
  }
  const injector = inject(Injector);
  return next(req).pipe(
    catchError((err: unknown) => {
      if (!(err instanceof HttpErrorResponse)) {
        return throwError(() => err);
      }
      const stato = injector.get(StatoAppService);
      stato.set('salvataggio', false);
      if (!req.context.get(IGNORA_AUTH_MODULE)) {
        if (err.status === 401) {
          if (stato.get('isUserKeycloak')) {
            document.cookie = `KC_REDIRECT=${encodeURIComponent('/#' + injector.get(Router).url)}; path=/`;
            location.href = '/sso/login';
          }
          return injector.get(EventiAuthService).accoda(req, next, err);
        } else if (err.status === 403) {
          if (stato.get('isUserNotKeycloak')) {
            location.href = '/#/login';
          } else {
            injector.get(EventiAuthService).broadcast('event:auth-notAuthorized', err);
          }
        }
      }
      return throwError(() => err);
    }),
  );
};
