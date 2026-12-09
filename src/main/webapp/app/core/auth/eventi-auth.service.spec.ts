import { HttpEvent, HttpRequest, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { EventiAuthService } from './eventi-auth.service';

describe('EventiAuthService (ex http-auth-interceptor)', () => {
  let eventi: EventiAuthService;
  beforeEach(() => (eventi = TestBed.inject(EventiAuthService)));

  it('on/broadcast con gli stessi nomi di prima; la funzione restituita smette di ascoltare', () => {
    const ricevuti: unknown[] = [];
    const smetti = eventi.on('event:auth-notAuthorized', (d) => ricevuti.push(d));
    eventi.broadcast('event:auth-notAuthorized', 1);
    smetti();
    eventi.broadcast('event:auth-notAuthorized', 2);
    expect(ricevuti).toEqual([1]);
  });

  it('la richiesta in attesa avvisa loginRequired e riparte dopo loginConfirmed', () => {
    const avvisi: string[] = [];
    eventi.on('event:auth-loginRequired', () => avvisi.push('required'));
    eventi.on('event:auth-loginConfirmed', () => avvisi.push('confirmed'));
    const req = new HttpRequest('GET', 'api/x');
    const next = vi.fn(() => of(new HttpResponse({ body: 'ok' }) as HttpEvent<unknown>));
    const risposte: unknown[] = [];
    eventi.accoda(req, next, null).subscribe((e) => risposte.push((e as HttpResponse<string>).body));
    expect(avvisi).toEqual(['required']);
    expect(next).not.toHaveBeenCalled();
    eventi.loginConfirmed();
    expect(next).toHaveBeenCalledWith(req);
    expect(risposte).toEqual(['ok']);
    expect(avvisi).toEqual(['required', 'confirmed']);
    // il buffer e' vuoto: un secondo login non ripete nulla
    eventi.loginConfirmed();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('loginCancelled abbandona le richieste (o le rifiuta con il motivo)', () => {
    const annullato = vi.fn();
    eventi.on('event:auth-loginCancelled', annullato);
    const errori: unknown[] = [];
    eventi.accoda(new HttpRequest('GET', 'api/a'), () => of(), null).subscribe({ error: (e) => errori.push(e) });
    eventi.loginCancelled(undefined, 'uscita');
    expect(errori).toEqual(['uscita']);
    expect(annullato).toHaveBeenCalledTimes(1);
    const next = vi.fn(() => of());
    eventi.accoda(new HttpRequest('GET', 'api/b'), next, null).subscribe();
    eventi.loginCancelled();
    eventi.loginConfirmed();
    expect(next).not.toHaveBeenCalled();
  });
});
