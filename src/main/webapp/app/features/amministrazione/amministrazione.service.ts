import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap, throwError } from 'rxjs';

/** Valore di una metrica Dropwizard (gauges/counters/meters/timers/histograms di 'metrics/metrics'). */
export interface Metrica {
  value?: number;
  count?: number;
  mean?: number;
  min?: number;
  max?: number;
  p50?: number;
  p75?: number;
  p95?: number;
  p99?: number;
  mean_rate?: number;
  m1_rate?: number;
  m5_rate?: number;
  m15_rate?: number;
}

export interface Metriche {
  gauges?: Record<string, Metrica>;
  counters?: Record<string, Metrica>;
  meters?: Record<string, Metrica>;
  timers?: Record<string, Metrica>;
  histograms?: Record<string, Metrica>;
}

export interface ThreadInfo {
  threadName?: string;
  threadId?: number;
  threadState?: string;
  blockedTime?: number;
  blockedCount?: number;
  waitedTime?: number;
  waitedCount?: number;
  lockName?: string;
  stackTrace?: { className?: string; methodName?: string; fileName?: string; lineNumber?: number }[];
}

export interface StatoServizio {
  status?: string;
  error?: string;
  [altro: string]: unknown;
}

export type HealthCheck = Record<string, StatoServizio | string>;

export interface ConfigurazionePrefisso {
  prefix: string;
  properties: Record<string, unknown>;
}

export interface Logger {
  name: string;
  level: string;
}

export interface Audit {
  timestamp?: string;
  principal?: string;
  type?: string;
  data?: { message?: string; remoteAddress?: string };
  filtered?: boolean;
}

/** Livelli che la pagina Logs permette di impostare, nell'ordine dei pulsanti. */
export const LIVELLI_LOG = ['TRACE', 'DEBUG', 'INFO', 'WARN', 'ERROR'] as const;

/** Risposta di /management/metrics/{nome} (Micrometer). */
interface MisuraMicrometer {
  name?: string;
  measurements?: { statistic: string; value: number }[];
  availableTags?: { tag: string; values: string[] }[];
}

/** Chiavi Dropwizard che la pagina Metrics legge (struttura della risposta 'metrics/metrics'). */
export const FILTRO_HTTP = 'com.codahale.metrics.servlet.InstrumentedFilter';
export const POOL = 'HikariPool-0.pool';
const CACHE = 'net.sf.ehcache.Cache';

/** Base degli endpoint dell'actuator di Spring Boot 3 (management.endpoints.web.base-path). */
const M = 'management';

/** Statistica di una misura Micrometer (COUNT, TOTAL_TIME, MAX, VALUE, ACTIVE_TASKS...). */
export function statistica(m: MisuraMicrometer | null | undefined, nome: string): number | undefined {
  return m?.measurements?.find((x) => x.statistic === nome)?.value;
}

function tag(m: MisuraMicrometer | null | undefined, nome: string): string[] {
  return m?.availableTags?.find((t) => t.tag === nome)?.values ?? [];
}

/** Timer Micrometer (secondi) → timer Dropwizard: count, mean e max. */
export function timer(m: MisuraMicrometer | null | undefined): Metrica {
  const count = statistica(m, 'COUNT');
  const totale = statistica(m, 'TOTAL_TIME');
  return { count, mean: count && totale != null ? totale / count : undefined, max: statistica(m, 'MAX') };
}

/**
 * Converte le misure Micrometer (Spring Boot 3) nella struttura Dropwizard 'metrics/metrics'
 * letta dalla pagina Metrics. Le misure mancanti restano vuote.
 */
export function daMicrometer(v: Record<string, MisuraMicrometer | null>, extra: Record<string, MisuraMicrometer | null> = {}): Metriche {
  const val = (k: string, st = 'VALUE') => statistica(v[k], st);
  const gauges: Record<string, Metrica> = {};
  const g = (k: string, value: number | undefined) => {
    if (value != null) gauges[k] = { value };
  };
  const heapUsato = val('heapUsato');
  const nonHeapUsato = val('nonHeapUsato');
  g('jvm.memory.heap.used', heapUsato);
  g('jvm.memory.heap.max', val('heapMax'));
  g('jvm.memory.non-heap.used', nonHeapUsato);
  g('jvm.memory.non-heap.committed', val('nonHeapCommitted'));
  g('jvm.memory.total.used', heapUsato != null && nonHeapUsato != null ? heapUsato + nonHeapUsato : undefined);
  const heapMax = val('heapMax');
  const nonHeapCommitted = val('nonHeapCommitted');
  g('jvm.memory.total.max', heapMax != null && nonHeapCommitted != null ? heapMax + nonHeapCommitted : undefined);
  g('jvm.threads.count', val('threadVivi'));
  g('jvm.threads.runnable.count', val('threadRunnable'));
  g('jvm.threads.waiting.count', val('threadWaiting'));
  g('jvm.threads.timed_waiting.count', val('threadTimedWaiting'));
  g('jvm.threads.blocked.count', val('threadBlocked'));
  const ms = (x?: number) => (x == null ? undefined : Math.round(x * 1000));
  g('jvm.garbage.PS-MarkSweep.count', val('gcMajor', 'COUNT'));
  g('jvm.garbage.PS-MarkSweep.time', ms(val('gcMajor', 'TOTAL_TIME')));
  g('jvm.garbage.PS-Scavenge.count', val('gcMinor', 'COUNT'));
  g('jvm.garbage.PS-Scavenge.time', ms(val('gcMinor', 'TOTAL_TIME')));

  const timers: Record<string, Metrica> = {};
  const meters: Record<string, Metrica> = {};
  const counters: Record<string, Metrica> = {};
  const histograms: Record<string, Metrica> = {};
  if (v['http']) timers[`${FILTRO_HTTP}.requests`] = timer(v['http']);
  const attive = val('httpAttive', 'ACTIVE_TASKS');
  if (attive != null) counters[`${FILTRO_HTTP}.activeRequests`] = { count: attive };
  const uptime = val('uptime');
  const meter = (m: MisuraMicrometer | null | undefined): Metrica => {
    const count = statistica(m, 'COUNT') ?? 0;
    return { count, mean_rate: uptime ? count / uptime : undefined };
  };
  meters[`${FILTRO_HTTP}.responseCodes.ok`] = meter(v['http200']);
  meters[`${FILTRO_HTTP}.responseCodes.notFound`] = meter(v['http404']);
  meters[`${FILTRO_HTTP}.responseCodes.serverError`] = meter(v['http5xx']);

  g(`${POOL}.ActiveConnections`, val('poolAttive'));
  g(`${POOL}.TotalConnections`, val('poolTotali'));
  if (v['poolUso']) {
    const t = timer(v['poolUso']);
    histograms[`${POOL}.Usage`] = { count: t.count, mean: t.mean != null ? t.mean * 1000 : undefined, max: t.max != null ? t.max * 1000 : undefined };
  }

  for (const [chiave, m] of Object.entries(extra)) {
    if (!m) continue;
    const [tipo, nome] = chiave.split('|');
    if (tipo === 'uri') {
      // tempi delle chiamate REST, come i timer 'web.rest' di Dropwizard
      timers[`web.rest ${nome}`] = timer(m);
    } else if (tipo === 'cacheHit' || tipo === 'cacheMiss' || tipo === 'cacheSize' || tipo === 'cacheEvict') {
      const base = `${CACHE}.${nome}`;
      timers[`${base}.gets`] ??= {};
      const k = { cacheHit: 'hits', cacheMiss: 'misses', cacheSize: 'objects', cacheEvict: 'eviction-count' }[tipo];
      g(`${base}.${k}`, statistica(m, tipo === 'cacheSize' ? 'VALUE' : 'COUNT'));
    }
  }
  return { gauges, counters, meters, timers, histograms };
}

/** Risposta di /management/health (Boot 3: componenti in 'components') → { status, db: {...}, diskSpace: {...} }. */
export function daHealth(data: unknown): HealthCheck {
  if (!data || typeof data !== 'object') return {};
  const d = data as { status?: string; components?: Record<string, { status?: string; details?: Record<string, unknown> }> };
  if (!d.components) return d as HealthCheck;
  const out: HealthCheck = { status: d.status ?? '' };
  for (const [nome, c] of Object.entries(d.components)) {
    out[nome] = { ...(c.details ?? {}), status: c.status };
  }
  return out;
}

/** Risposta di /management/configprops (Boot 3: contexts → beans) → elenco { prefix, properties }. */
export function daConfigprops(data: unknown): ConfigurazionePrefisso[] {
  const d = (data ?? {}) as { contexts?: Record<string, { beans?: Record<string, ConfigurazionePrefisso> }> };
  if (!d.contexts) return Object.values((data ?? {}) as Record<string, ConfigurazionePrefisso>);
  return Object.values(d.contexts).flatMap((c) => Object.values(c.beans ?? {}));
}

/** Risposta di /management/loggers → [{ name, level }] con il livello effettivo. */
export function daLoggers(data: unknown): Logger[] {
  const d = (data ?? {}) as { loggers?: Record<string, { configuredLevel?: string | null; effectiveLevel?: string }> };
  if (Array.isArray(data)) return data as Logger[];
  return Object.entries(d.loggers ?? {}).map(([name, l]) => ({ name, level: l.effectiveLevel ?? l.configuredLevel ?? '' }));
}

/** Eventi di /management/auditevents → righe della pagina Audits, solo fino a 'toDate' (yyyy-mm-dd) compreso. */
export function daAuditEvents(data: unknown, toDate: string): Audit[] {
  const d = (data ?? {}) as { events?: { timestamp?: string; principal?: string; type?: string; data?: Record<string, unknown> }[] };
  const fine = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : Infinity;
  return (d.events ?? [])
    .filter((e) => !e.timestamp || new Date(e.timestamp).getTime() <= fine)
    .map((e) => {
      const dati = e.data ?? {};
      const dettagli = (dati['details'] ?? {}) as Record<string, unknown>;
      return {
        timestamp: e.timestamp,
        principal: e.principal,
        type: e.type,
        data: {
          message: (dati['message'] as string | undefined) ?? (dati['type'] as string | undefined),
          remoteAddress: dettagli['remoteAddress'] as string | undefined,
        },
      };
    });
}

/**
 * Chiamate delle pagine di amministrazione (metriche, dump dei thread, health, configurazione, log e audit):
 * si usano gli endpoint dell'actuator sotto /management e le risposte sono convertite nella struttura
 * letta dalle pagine.
 */
@Injectable({ providedIn: 'root' })
export class AmministrazioneService {
  private readonly http = inject(HttpClient);

  private misura(nome: string, ...tags: string[]): Observable<MisuraMicrometer | null> {
    let params = new HttpParams();
    for (const t of tags) params = params.append('tag', t);
    return this.http.get<MisuraMicrometer>(`${M}/metrics/${nome}`, { params }).pipe(catchError(() => of(null)));
  }

  metriche(): Observable<Metriche> {
    const base: Record<string, Observable<MisuraMicrometer | null>> = {
      heapUsato: this.misura('jvm.memory.used', 'area:heap'),
      heapMax: this.misura('jvm.memory.max', 'area:heap'),
      nonHeapUsato: this.misura('jvm.memory.used', 'area:nonheap'),
      nonHeapCommitted: this.misura('jvm.memory.committed', 'area:nonheap'),
      threadVivi: this.misura('jvm.threads.live'),
      threadRunnable: this.misura('jvm.threads.states', 'state:runnable'),
      threadWaiting: this.misura('jvm.threads.states', 'state:waiting'),
      threadTimedWaiting: this.misura('jvm.threads.states', 'state:timed-waiting'),
      threadBlocked: this.misura('jvm.threads.states', 'state:blocked'),
      gcMajor: this.misura('jvm.gc.pause', 'action:end of major GC'),
      gcMinor: this.misura('jvm.gc.pause', 'action:end of minor GC'),
      uptime: this.misura('process.uptime'),
      http: this.misura('http.server.requests'),
      httpAttive: this.misura('http.server.requests.active'),
      http200: this.misura('http.server.requests', 'status:200'),
      http404: this.misura('http.server.requests', 'status:404'),
      http5xx: this.misura('http.server.requests', 'outcome:SERVER_ERROR'),
      poolAttive: this.misura('hikaricp.connections.active'),
      poolTotali: this.misura('hikaricp.connections'),
      poolUso: this.misura('hikaricp.connections.usage'),
      cache: this.misura('cache.gets'),
    };
    return forkJoin(base).pipe(
      switchMap((v) => {
        // tempi per servizio REST (una chiamata per URI, al massimo 60) e statistiche per cache
        const uri = tag(v['http'], 'uri').filter((u) => /^\/(api|app\/rest)\//.test(u)).slice(0, 60);
        const cache = tag(v['cache'], 'cache');
        const extra: Record<string, Observable<MisuraMicrometer | null>> = {};
        for (const u of uri) extra[`uri|${u}`] = this.misura('http.server.requests', `uri:${u}`);
        for (const c of cache) {
          extra[`cacheHit|${c}`] = this.misura('cache.gets', `cache:${c}`, 'result:hit');
          extra[`cacheMiss|${c}`] = this.misura('cache.gets', `cache:${c}`, 'result:miss');
          extra[`cacheSize|${c}`] = this.misura('cache.size', `cache:${c}`);
          extra[`cacheEvict|${c}`] = this.misura('cache.evictions', `cache:${c}`);
        }
        return (Object.keys(extra).length ? forkJoin(extra) : of({})).pipe(map((e) => daMicrometer(v, e)));
      }),
    );
  }

  threadDump(): Observable<ThreadInfo[]> {
    return this.http
      .get<{ threads?: ThreadInfo[] } | ThreadInfo[]>(`${M}/threaddump`, { headers: { Accept: 'application/json' } })
      .pipe(map((d) => (Array.isArray(d) ? d : (d?.threads ?? []))));
  }

  /** Con un servizio DOWN il server risponde 503 con lo stesso corpo: si converte anche quello. */
  health(): Observable<HealthCheck> {
    return this.http.get<unknown>(`${M}/health`).pipe(
      map(daHealth),
      catchError((err: HttpErrorResponse) =>
        throwError(() => new HttpErrorResponse({ error: daHealth(err.error), status: err.status, statusText: err.statusText, url: err.url ?? undefined })),
      ),
    );
  }

  /** Come ConfigurationService.get: i valori della risposta ordinati per prefisso. */
  configurazione(): Observable<ConfigurazionePrefisso[]> {
    return this.http.get<unknown>(`${M}/configprops`).pipe(map((data) => ordina(daConfigprops(data), 'prefix', false)));
  }

  loggers(): Observable<Logger[]> {
    return this.http.get<unknown>(`${M}/loggers`).pipe(map(daLoggers));
  }

  cambiaLivello(name: string, level: string): Observable<unknown> {
    return this.http.post(`${M}/loggers/${encodeURIComponent(name)}`, { configuredLevel: level });
  }

  /** fromDate/toDate 'yyyy-mm-dd': il server filtra dall'inizio di fromDate, qui si taglia dopo toDate. */
  audits(fromDate: string, toDate: string): Observable<Audit[]> {
    const params: Record<string, string> = fromDate ? { after: new Date(`${fromDate}T00:00:00`).toISOString() } : {};
    return this.http.get<unknown>(`${M}/auditevents`, { params }).pipe(map((d) => daAuditEvents(d, toDate)));
  }
}

/** Ordinamento su un campo (anche annidato, es. 'data.message'). */
export function ordina<T>(righe: T[], campo: string, inverso: boolean): T[] {
  const valore = (r: T) => campo.split('.').reduce<unknown>((o, k) => (o == null ? o : (o as Record<string, unknown>)[k]), r);
  return [...righe].sort((a, b) => {
    const va = valore(a);
    const vb = valore(b);
    const c = va == null ? (vb == null ? 0 : -1) : vb == null ? 1 : va < vb ? -1 : va > vb ? 1 : 0;
    return inverso ? -c : c;
  });
}

/** Filtro con una stringa: cerca il testo in tutti i valori. */
export function contiene(riga: unknown, testo: string): boolean {
  if (!testo) {
    return true;
  }
  const t = testo.toLowerCase();
  const cerca = (v: unknown): boolean =>
    v == null ? false : typeof v === 'object' ? Object.values(v as object).some(cerca) : String(v).toLowerCase().includes(t);
  return cerca(riga);
}

/** Formattazione dei numeri con separatori italiani. */
export function numero(v: number | null | undefined, decimali = 0): string {
  if (v == null || !isFinite(v)) {
    return '';
  }
  return v.toLocaleString('it-IT', { minimumFractionDigits: decimali, maximumFractionDigits: decimali });
}
