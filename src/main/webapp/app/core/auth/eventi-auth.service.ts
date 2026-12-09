import { HttpEvent, HttpHandlerFn, HttpRequest } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, Subscriber } from 'rxjs';

/** Nomi degli eventi dell'autenticazione. */
export type EventoAuth = 'event:auth-loginConfirmed' | 'event:auth-loginRequired' | 'event:auth-notAuthorized' | 'event:auth-loginCancelled';

interface RichiestaInAttesa {
  req: HttpRequest<unknown>;
  next: HttpHandlerFn;
  subscriber: Subscriber<HttpEvent<unknown>>;
}

/**
 * Eventi dell'autenticazione e richieste in attesa del login: una richiesta che riceve 401 resta in attesa e viene ripetuta quando il
 * login e' confermato (loginConfirmed) o abbandonata quando l'utente esce (loginCancelled).
 */
@Injectable({ providedIn: 'root' })
export class EventiAuthService {
  private readonly listeners = new Map<string, Set<(data?: unknown) => void>>();
  private buffer: RichiestaInAttesa[] = [];

  on(evento: EventoAuth, listener: (data?: unknown) => void): () => void {
    if (!this.listeners.has(evento)) {
      this.listeners.set(evento, new Set());
    }
    this.listeners.get(evento)!.add(listener);
    return () => this.listeners.get(evento)?.delete(listener);
  }

  broadcast(evento: string, data?: unknown): void {
    this.listeners.get(evento)?.forEach((listener) => listener(data));
  }

  /** Mette la richiesta in attesa del login e avvisa che serve autenticarsi. */
  accoda(req: HttpRequest<unknown>, next: HttpHandlerFn, data: unknown): Observable<HttpEvent<unknown>> {
    return new Observable<HttpEvent<unknown>>((subscriber) => {
      this.buffer.push({ req, next, subscriber });
      this.broadcast('event:auth-loginRequired', data);
    });
  }

  /** Login riuscito: avvisa e ripete le richieste in attesa. */
  loginConfirmed(data?: unknown): void {
    this.broadcast('event:auth-loginConfirmed', data);
    const inAttesa = this.buffer;
    this.buffer = [];
    inAttesa.forEach(({ req, next, subscriber }) => next(req).subscribe(subscriber));
  }

  /** Login annullato: le richieste in attesa sono abbandonate (o rifiutate se c'e' un motivo). */
  loginCancelled(data?: unknown, reason?: unknown): void {
    if (reason) {
      this.buffer.forEach(({ subscriber }) => subscriber.error(reason));
    }
    this.buffer = [];
    this.broadcast('event:auth-loginCancelled', data);
  }
}
