import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { authTokenInterceptor } from './auth-token.interceptor';

describe('authTokenInterceptor', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([authTokenInterceptor])), provideHttpClientTesting()] });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => ctrl.verify());

  const richiesta = (url: string, metodo: 'get' | 'post' = 'get') => {
    (metodo === 'get' ? http.get(url) : http.post(url, {})).subscribe();
    const req = ctrl.expectOne(url);
    req.flush({});
    return req.request.headers;
  };

  it('marca le chiamate del backend con X-Requested-With (richiesto dal backend con il cookie per POST/PUT/DELETE)', () => {
    expect(richiesta('api/rest/ordiniMissione').get('X-Requested-With')).toBe('XMLHttpRequest');
    expect(richiesta('api/rest/ordiniMissione', 'post').get('X-Requested-With')).toBe('XMLHttpRequest');
    expect(richiesta(window.location.origin + '/api/account').get('X-Requested-With')).toBe('XMLHttpRequest');
  });

  it('non aggiunge mai Authorization: il token e\' nel cookie HttpOnly', () => {
    localStorage.setItem('token', JSON.stringify({ access_token: 'T1' }));
    expect(richiesta('api/rest/x').get('Authorization')).toBeNull();
    localStorage.clear();
  });

  it('non tocca le chiamate verso altri host', () => {
    expect(richiesta('https://altro.example.org/x').get('X-Requested-With')).toBeNull();
  });
});
