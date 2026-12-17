import { Injectable, Type, inject } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  BaseRouteReuseStrategy,
  CanActivateFn,
  Route,
  UrlMatcher,
  UrlSegment,
} from '@angular/router';

import { AuthService } from '../auth/auth.service';
import { confermaUscita } from './modifiche-non-salvate';

/**
 * Rotte con indirizzi #/percorso e parametri facoltativi come
 * '/ordine-missione/:idMissione?/:validazione?'. Ogni percorso e' confrontato con un'espressione
 * regolare, nell'ordine di definizione: la prima rotta che corrisponde apre la pagina.
 */
export function percorsoNgRoute(path: string): UrlMatcher {
  const chiavi: string[] = [];
  const pattern = path
    .replace(/([().])/g, '\\$1')
    .replace(/(\/)?:(\w+)(\*\?|[?*])?/g, (_: string, slash: string | undefined, chiave: string, opzione: string | undefined) => {
      const facoltativo = opzione === '?' || opzione === '*?';
      const stella = opzione === '*' || opzione === '*?';
      chiavi.push(chiave);
      const s = slash || '';
      return (facoltativo ? '(?:' + s : s + '(?:') + (stella ? '(.+?)' : '([^/]+)') + (facoltativo ? '?)?' : ')');
    })
    .replace(/([/$*])/g, '\\$1');
  const re = new RegExp('^' + pattern + '(?:[?#]|$)');
  return (segmenti: UrlSegment[]) => {
    const m = re.exec('/' + segmenti.map((s) => s.path).join('/'));
    if (!m) {
      return null;
    }
    const posParams: Record<string, UrlSegment> = {};
    chiavi.forEach((chiave, i) => {
      if (m[i + 1]) {
        posParams[chiave] = new UrlSegment(m[i + 1], {});
      }
    });
    return { consumed: segmenti, posParams };
  };
}

/** Parametri della pagina corrente: percorso e query. */
@Injectable({ providedIn: 'root' })
export class ParametriRottaService {
  private parametri: Record<string, string | undefined> = {};

  imposta(rotta: ActivatedRouteSnapshot): void {
    this.parametri = { ...rotta.queryParams, ...rotta.params };
  }

  correnti(): Record<string, string | undefined> {
    return this.parametri;
  }
}

/**
 * Verifica della sessione a ogni cambio di pagina: non blocca la
 * navigazione; se serve il login o mancano i ruoli l'utente viene spostato dagli eventi di AuthService.
 */
export function verificaAccesso(authorizedRoles: string[]): CanActivateFn {
  return (rotta) => {
    inject(ParametriRottaService).imposta(rotta);
    inject(AuthService).cambioRotta(authorizedRoles);
    return true;
  };
}

/** Pagina della rotta: il componente, oppure la funzione che carica il suo file (import dinamico). */
export type PaginaRotta = Type<unknown> | (() => Promise<Type<unknown>>);

/**
 * Rotta con percorso e ruoli ammessi (access.authorizedRoles). Uscendo dalla pagina, se ha modifiche non salvate
 * (ModificheService, segnate da appTracciaModifiche), si chiede conferma.
 */
export function rotta(path: string, pagina: PaginaRotta, authorizedRoles: string[]): Route {
  return {
    matcher: percorsoNgRoute(path),
    ...(eComponente(pagina) ? { component: pagina } : { loadComponent: pagina }),
    canActivate: [verificaAccesso(authorizedRoles)],
    canDeactivate: [confermaUscita],
    runGuardsAndResolvers: 'paramsOrQueryParamsChange',
  };
}

/**
 * La pagina si ricrea quando cambiano i parametri del percorso o della
 * query; resta la stessa solo se l'indirizzo non cambia.
 */
export class RicreaPaginaStrategy extends BaseRouteReuseStrategy {
  override shouldReuseRoute(futura: ActivatedRouteSnapshot, corrente: ActivatedRouteSnapshot): boolean {
    return (
      futura.routeConfig === corrente.routeConfig &&
      uguali(futura.params, corrente.params) &&
      uguali(futura.queryParams, corrente.queryParams)
    );
  }
}

function uguali(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
}

/** Le classi dei componenti hanno il prototipo; le funzioni freccia che li caricano no. */
function eComponente(pagina: PaginaRotta): pagina is Type<unknown> {
  return typeof pagina === 'function' && 'prototype' in pagina && pagina.prototype !== undefined;
}
