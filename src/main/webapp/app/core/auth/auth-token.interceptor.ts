import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { AccessTokenService } from './access-token.service';

/**
 * Aggiunge l'intestazione Authorization alle chiamate verso il backend dell'applicazione
 * Le URL assolute verso altri host
 * e la richiesta del token (oauth/token) non vengono toccate.
 */
export const authTokenInterceptor: HttpInterceptorFn = (req, next) => {
  const isAppBackend = !/^https?:\/\//i.test(req.url) || req.url.startsWith(window.location.origin);
  const isTokenRequest = req.url.includes('oauth/token');
  if (!isAppBackend || isTokenRequest || req.headers.has('Authorization')) {
    return next(req);
  }
  const token = inject(AccessTokenService).getToken();
  return next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req);
};
