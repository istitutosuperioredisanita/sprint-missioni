import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { StatoAppService } from '../sessione/stato-app.service';
import { EventiAuthService } from './eventi-auth.service';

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
