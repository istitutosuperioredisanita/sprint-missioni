import { HttpInterceptorFn } from '@angular/common/http';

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
