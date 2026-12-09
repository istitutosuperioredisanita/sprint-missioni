import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Voce delle FAQ come la restituisce il backend (api/rest/config/faq). */
export interface Faq {
  tipo?: string;
  anomalia?: string;
  risposta?: string;
}

@Injectable({ providedIn: 'root' })
export class FaqService {
  private readonly http = inject(HttpClient);

  getFaq(): Observable<Faq[]> {
    return this.http.get<Faq[]>('api/rest/config/faq');
  }
}
