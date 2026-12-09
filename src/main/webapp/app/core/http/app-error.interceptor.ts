import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject, Injector } from '@angular/core';
import { catchError, throwError } from 'rxjs';

import { RICHIESTA_AUTH } from '../auth/auth-module.interceptor';
import { SessioneAppService } from '../sessione/sessione-app.service';
import { UiService } from '../ui/ui.service';

/** Stati per cui il backend restituisce {isFromApplication: true, message} con un messaggio per l'utente. */
const APP_ERROR_STATUSES = [400, 401, 403, 406, 412, 500];

/** Corpo degli errori applicativi (it.cnr.si.missioni.util.JSONResponseEntity). */
export interface AppErrorBody {
  isFromApplication?: boolean;
  message?: string;
}

/** True se l'errore e' gia' stato mostrato all'utente in popup da questo interceptor. */
export function isApplicationError(err: unknown): boolean {
  return err instanceof HttpErrorResponse && !!parseBody(err.error)?.isFromApplication;
}

/**
 * Errori delle chiamate al backend:
 * - errori applicativi del server mostrati in popup;
 * - 401: l'utente viene mandato al login (evento 'event:auth-loginRequired'); per le richieste
 *   dell'autenticazione se ne occupa authModuleInterceptor.
 */
export const appErrorInterceptor: HttpInterceptorFn = (req, next) => {
  const injector = inject(Injector);
  return next(req).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse) {
        const body = parseBody(err.error);
        if (APP_ERROR_STATUSES.includes(err.status) && body?.isFromApplication && body.message) {
          injector.get(UiService).error(body.message);
        }
        if (err.status === 401 && !req.url.includes('oauth/token') && !req.context.get(RICHIESTA_AUTH)) {
          injector.get(SessioneAppService).broadcast('event:auth-loginRequired', err);
        }
      }
      return throwError(() => err);
    }),
  );
};

function parseBody(body: unknown): AppErrorBody | null {
  if (typeof body === 'string') {
    try {
      return JSON.parse(body) as AppErrorBody;
    } catch {
      return null;
    }
  }
  return body && typeof body === 'object' ? (body as AppErrorBody) : null;
}
