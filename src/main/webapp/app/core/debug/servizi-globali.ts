import { HttpClient } from '@angular/common/http';
import { Injector } from '@angular/core';
import { Router } from '@angular/router';

import { AuthService } from '../auth/auth.service';
import { COSTANTI, LANGUAGES, SIGLA_REST, USER_ROLES } from '../costanti/costanti';
import { DateUtils } from '../date/date-utils.service';
import { ProxyService } from '../proxy/proxy.service';
import { SessioneAppService } from '../sessione/sessione-app.service';
import { SessioneService } from '../sessione/sessione.service';
import { UiService } from '../ui/ui.service';

/**
 * Accesso ai servizi principali dalla console del browser e dai test end-to-end, per nome:
 *   window.missioni.get('ProxyService').getPersons('000.001')
 */
export function esponiServizi(injector: Injector): void {
  const servizi: Record<string, () => unknown> = {
    ui: () => injector.get(UiService),
    ProxyService: () => injector.get(ProxyService),
    DateUtils: () => injector.get(DateUtils),
    Session: () => injector.get(SessioneService),
    sessione: () => injector.get(SessioneAppService),
    auth: () => injector.get(AuthService),
    HttpClient: () => injector.get(HttpClient),
    Router: () => injector.get(Router),
    COSTANTI: () => COSTANTI,
    USER_ROLES: () => USER_ROLES,
    SIGLA_REST: () => SIGLA_REST,
    LANGUAGES: () => LANGUAGES,
  };
  (window as unknown as { missioni: object }).missioni = {
    get: (nome: string) => servizi[nome]?.(),
    has: (nome: string) => nome in servizi,
  };
}
