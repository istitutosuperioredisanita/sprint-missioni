import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { authTokenInterceptor } from './auth-token.interceptor';

describe('authTokenInterceptor', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  beforeEach(() => {
    localStorage.setItem('token', JSON.stringify({ access_token: 'T1' }));
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([authTokenInterceptor])), provideHttpClientTesting()] });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    ctrl.verify();
    localStorage.clear();
  });

  const intestazione = (url: string, headers?: Record<string, string>) => {
    http.get(url, { headers }).subscribe();
    const req = ctrl.expectOne(url);
    req.flush({});
    return req.request.headers.get('Authorization');
  };

  it('aggiunge Bearer alle chiamate del backend', () => {
    expect(intestazione('api/rest/ordiniMissione')).toBe('Bearer T1');
    expect(intestazione(window.location.origin + '/api/account')).toBe('Bearer T1');
  });

  it('non tocca altri host, oauth/token e chi ha gia\' l\'intestazione', () => {
    expect(intestazione('https://altro.example.org/x')).toBeNull();
    expect(intestazione('oauth/token')).toBeNull();
    expect(intestazione('api/x', { Authorization: 'Basic zzz' })).toBe('Basic zzz');
  });

  it('senza token la richiesta parte senza intestazione', () => {
    localStorage.clear();
    expect(intestazione('api/rest/x')).toBeNull();
  });
});
