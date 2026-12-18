import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, ActivatedRouteSnapshot, UrlSegment } from '@angular/router';

import { ModificheService } from './modifiche-non-salvate';
import { percorsoNgRoute, RicreaPaginaStrategy, rotta } from './rotte';

describe('ModificheService', () => {
  let modifiche: ModificheService;
  const campi: HTMLElement[] = [];

  function crea<K extends 'input' | 'textarea' | 'select'>(tag: K, prepara?: (el: HTMLElementTagNameMap[K]) => void): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    prepara?.(el);
    document.body.append(el);
    campi.push(el);
    return el;
  }

  /** L'utente raggiunge il campo, lo cambia e il browser manda l'evento. */
  function scrivi(el: HTMLInputElement | HTMLTextAreaElement, valore: string): void {
    modifiche.ricorda(el);
    el.value = valore;
    modifiche.cambiato(el);
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    modifiche = TestBed.inject(ModificheService);
    modifiche.registra();
  });

  afterEach(() => {
    campi.splice(0).forEach((el) => el.remove());
    modifiche.rilascia();
  });

  it('un testo cambiato conta; riscritto com\'era non conta piu\'', () => {
    const note = crea('textarea', (el) => (el.value = 'iniziale'));
    scrivi(note, 'iniziale e altro');
    expect(modifiche.modificato()).toBe(true);
    scrivi(note, 'iniziale');
    expect(modifiche.modificato()).toBe(false);
  });

  it('spunta messa e tolta: nessuna modifica, anche senza fuoco sulla casella', () => {
    const spunta = crea('input', (el) => (el.type = 'checkbox'));
    spunta.checked = true;
    modifiche.cambiato(spunta);
    expect(modifiche.modificato()).toBe(true);
    spunta.checked = false;
    modifiche.cambiato(spunta);
    expect(modifiche.modificato()).toBe(false);
  });

  it('la stessa voce scelta di nuovo in una select non conta', () => {
    const select = crea('select', (el) => {
      el.append(new Option('A', 'a'), new Option('B', 'b'));
      el.value = 'a';
    });
    modifiche.ricorda(select);
    select.value = 'a';
    modifiche.cambiato(select);
    expect(modifiche.modificato()).toBe(false);
    select.value = 'b';
    modifiche.cambiato(select);
    expect(modifiche.modificato()).toBe(true);
  });

  it('valori rimessi dal codice ("Annulla"): controlla() li ricalcola senza eventi', () => {
    const campo = crea('input', (el) => (el.value = 'Roma'));
    scrivi(campo, 'Milano');
    expect(modifiche.controlla()).toBe(true);
    campo.value = 'Roma';
    expect(modifiche.controlla()).toBe(false);
  });

  it('un campo tolto dalla pagina non conta piu\'', () => {
    const campo = crea('input');
    scrivi(campo, 'testo');
    campo.remove();
    expect(modifiche.controlla()).toBe(false);
  });

  it('azioni (segna) e file scelti contano sempre; il salvataggio azzera tutto', () => {
    const file = crea('input', (el) => (el.type = 'file'));
    modifiche.cambiato(file);
    expect(modifiche.modificato()).toBe(true);
    modifiche.salvate();
    expect(modifiche.modificato()).toBe(false);
    modifiche.segna();
    expect(modifiche.controlla()).toBe(true);
    modifiche.salvate();
    expect(modifiche.controlla()).toBe(false);
  });

  it('senza una pagina che segue le modifiche non si conta nulla', () => {
    modifiche.rilascia();
    const campo = crea('input');
    scrivi(campo, 'testo');
    expect(modifiche.controlla()).toBe(false);
    modifiche.registra();
  });
});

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
  it('carica la pagina con loadComponent', () => {
    const carica = () => Promise.resolve(PaginaFinta);
    const pigra = rotta('/b', carica, ['x']);
    expect(pigra.loadComponent).toBe(carica);
    expect(pigra.component).toBeUndefined();
    expect(pigra.canActivate?.length).toBe(1);
    expect(pigra.runGuardsAndResolvers).toBe('paramsOrQueryParamsChange');
    expect(pigra.data).toBeUndefined();
  });

  it('passa i dati alla pagina (data)', () => {
    const conDati = rotta('/c', () => Promise.resolve(PaginaFinta), ['x'], { mezzo: 'taxi' });
    expect(conDati.data).toEqual({ mezzo: 'taxi' });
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
