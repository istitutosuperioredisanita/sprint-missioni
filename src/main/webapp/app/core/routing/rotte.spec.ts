import { Component } from '@angular/core';
import { ActivatedRouteSnapshot, UrlSegment } from '@angular/router';

import { percorsoNgRoute, RicreaPaginaStrategy, rotta } from './rotte';

const segmenti = (url: string) => url.split('/').filter(Boolean).map((p) => new UrlSegment(p, {}));
const parametri = (path: string, url: string) => {
  const esito = percorsoNgRoute(path)(segmenti(url), null as never, null as never);
  return esito ? Object.fromEntries(Object.entries(esito.posParams ?? {}).map(([k, v]) => [k, v.path])) : null;
};

describe('percorsoNgRoute (stesse regole di ngRoute)', () => {
  it('percorso fisso', () => {
    expect(parametri('/faq', '/faq')).toEqual({});
    expect(parametri('/faq', '/faq/altro')).toBeNull();
    expect(parametri('/faq', '/manual')).toBeNull();
  });

  it('parametri facoltativi: presenti, in parte o assenti', () => {
    const p = '/ordine-missione/:idMissione?/:validazione?';
    expect(parametri(p, '/ordine-missione')).toEqual({});
    expect(parametri(p, '/ordine-missione/12')).toEqual({ idMissione: '12' });
    expect(parametri(p, '/ordine-missione/12/S')).toEqual({ idMissione: '12', validazione: 'S' });
    expect(parametri(p, '/ordine-missione/12/S/troppo')).toBeNull();
  });

  it('parametri obbligatori in mezzo a quelli facoltativi', () => {
    const p = '/rimborso-missione/rimborso-missione-dettagli/:idRimborsoMissione/:validazione?/:inizioMissione/:fineMissione';
    expect(parametri(p, '/rimborso-missione/rimborso-missione-dettagli/5/S/2026-01-01/2026-01-03')).toEqual({
      idRimborsoMissione: '5',
      validazione: 'S',
      inizioMissione: '2026-01-01',
      fineMissione: '2026-01-03',
    });
    expect(parametri(p, '/rimborso-missione/rimborso-missione-dettagli/5/2026-01-01/2026-01-03')).toEqual({
      idRimborsoMissione: '5',
      inizioMissione: '2026-01-01',
      fineMissione: '2026-01-03',
    });
    expect(parametri(p, '/rimborso-missione/rimborso-missione-dettagli/5')).toBeNull();
  });

  it('un percorso piu\' specifico non e\' preso da uno piu\' generico', () => {
    // '/ordine-missione/taxi/7' corrisponde anche a ordine-missione/:idMissione?/:validazione? :
    // per questo conta l'ordine delle rotte
    expect(parametri('/ordine-missione/:idMissione?/:validazione?', '/ordine-missione/taxi/7')).toEqual({ idMissione: 'taxi', validazione: '7' });
    expect(parametri('/ordine-missione/taxi/:idOrdineMissione/:validazione?', '/ordine-missione/taxi/7')).toEqual({ idOrdineMissione: '7' });
  });
});

@Component({ template: '' })
class PaginaFinta {}

describe('rotta()', () => {
  it('con il componente usa component, con una funzione loadComponent', () => {
    const subito = rotta('/a', PaginaFinta, ['x']);
    expect(subito.component).toBe(PaginaFinta);
    expect(subito.loadComponent).toBeUndefined();
    const carica = () => Promise.resolve(PaginaFinta);
    const pigra = rotta('/b', carica, ['x']);
    expect(pigra.loadComponent).toBe(carica);
    expect(pigra.component).toBeUndefined();
    expect(pigra.canActivate?.length).toBe(1);
    expect(pigra.runGuardsAndResolvers).toBe('paramsOrQueryParamsChange');
  });
});

describe('RicreaPaginaStrategy', () => {
  const strategia = new RicreaPaginaStrategy();
  const config = { path: 'x' };
  const snap = (params: Record<string, string>, queryParams: Record<string, string> = {}, routeConfig: object | null = config) =>
    ({ params, queryParams, routeConfig }) as unknown as ActivatedRouteSnapshot;

  it('riusa la pagina solo se rotta, parametri e query sono uguali', () => {
    expect(strategia.shouldReuseRoute(snap({ id: '1' }), snap({ id: '1' }))).toBe(true);
    expect(strategia.shouldReuseRoute(snap({ id: '1' }), snap({ id: '2' }))).toBe(false);
    expect(strategia.shouldReuseRoute(snap({ id: '1' }, { a: '1' }), snap({ id: '1' }))).toBe(false);
    expect(strategia.shouldReuseRoute(snap({}), snap({}, {}, { path: 'y' }))).toBe(false);
  });
});
