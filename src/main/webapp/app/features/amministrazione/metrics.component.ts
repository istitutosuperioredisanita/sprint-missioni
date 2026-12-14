import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslatePipe } from '@ngx-translate/core';

import { AmministrazioneService, FILTRO_HTTP, Metrica, Metriche, numero, POOL, ThreadInfo } from './amministrazione.service';
import { IconaComponent } from '../../shared/icona/icona.component';
import { BarraAvanzamentoComponent } from '../../shared/caricamento/barra-avanzamento.component';


/** Stati dei thread nell'ordine dei contatori del dump. */
export const STATI_THREAD = ['RUNNABLE', 'WAITING', 'TIMED_WAITING', 'BLOCKED'] as const;

/** Classe del badge per lo stato del thread. */
export function classeStatoThread(stato?: string): string {
  switch (stato) {
    case 'RUNNABLE':
      return 'amm__stato--ok';
    case 'WAITING':
      return 'amm__stato--info';
    case 'TIMED_WAITING':
      return 'amm__stato--warn';
    case 'BLOCKED':
      return 'amm__stato--ko';
    default:
      return '';
  }
}

/** Timer dei servizi e statistiche delle cache, calcolati dalle metriche. */
export function statistiche(metrics: Metriche): {
  servizi: { nome: string; v: Metrica }[];
  cache: { chiave: string; nome: string; v: Metrica }[];
} {
  const servizi: { nome: string; v: Metrica }[] = [];
  const cache = new Map<string, { chiave: string; nome: string; v: Metrica }>();
  for (const [key, value] of Object.entries(metrics.timers ?? {})) {
    if (key.indexOf('web.rest') !== -1 || key.indexOf('service') !== -1) {
      servizi.push({ nome: key.replace(/^web\.rest /, ''), v: value });
    }
    if (key.indexOf('net.sf.ehcache.Cache') !== -1) {
      // toglie gets o puts e tiene il nome del dominio
      const newKey = key.substring(0, key.lastIndexOf('.'));
      cache.set(newKey, { chiave: newKey, nome: newKey.substring(newKey.lastIndexOf('.') + 1), v: value });
    }
  }
  return { servizi, cache: [...cache.values()] };
}

/**
 * Metriche della JVM e delle richieste HTTP (rotta '#/metrics', solo amministratori).
 * 'metrics/metrics' e, a richiesta, il dump dei thread ('dump').
 */
@Component({
  selector: 'app-metrics',
  imports: [IconaComponent, BarraAvanzamentoComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../../shared/elenco/sezione.scss', './amministrazione.scss'],
  templateUrl: './metrics.component.html',
  styles: `
    .griglia { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; }
    .misura { margin-bottom: 14px; }
    .misura__testa { display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 4px; }
    .misura__valore { color: var(--mat-sys-on-surface-variant, #5d7083); }
    .riga-kv { display: flex; justify-content: space-between; padding: 4px 0; font-size: 13px;
      border-bottom: 1px solid var(--mat-sys-surface-container-high, #e6e6e6); }
    .barra { min-width: 140px; }
    .thread { padding: 8px 0; border-bottom: 1px solid var(--mat-sys-surface-container-high, #e6e6e6); font-size: 13px; }
    .thread__dettagli { color: var(--mat-sys-on-surface-variant, #5d7083); font-size: 12px; }
  `,
})
export class MetricsComponent implements OnInit {
  private readonly service = inject(AmministrazioneService);

  readonly numero = numero;
  readonly classeStatoThread = classeStatoThread;
  readonly statiThread = STATI_THREAD;

  readonly metrics = signal<Metriche>({});
  readonly updatingMetrics = signal(true);
  readonly stats = computed(() => statistiche(this.metrics()));

  readonly threadDump = signal<ThreadInfo[] | null>(null);
  readonly threadDumpFilter = signal<string | null>(null);
  /** Filtri del dump dei thread (null = tutti), mostrati come chip di Bootstrap Italia a due stati. */
  readonly filtriThread: readonly { valore: string | null; etichetta: string }[] = [
    { valore: null, etichetta: 'metrics.jvm.threads.all' },
    { valore: 'RUNNABLE', etichetta: 'metrics.jvm.threads.runnable' },
    { valore: 'WAITING', etichetta: 'metrics.jvm.threads.waiting' },
    { valore: 'TIMED_WAITING', etichetta: 'metrics.jvm.threads.timedwaiting' },
    { valore: 'BLOCKED', etichetta: 'metrics.jvm.threads.blocked' },
  ];
  readonly stackAperti = signal<ReadonlySet<number>>(new Set());
  readonly conteggiThread = computed<Record<string, number>>(() => {
    const c: Record<string, number> = { RUNNABLE: 0, WAITING: 0, TIMED_WAITING: 0, BLOCKED: 0 };
    for (const t of this.threadDump() ?? []) {
      if (t.threadState && t.threadState in c) {
        c[t.threadState] += 1;
      }
    }
    return { ...c, ALL: c['RUNNABLE'] + c['WAITING'] + c['TIMED_WAITING'] + c['BLOCKED'] };
  });
  readonly threadFiltrati = computed(() => {
    const f = this.threadDumpFilter();
    return (this.threadDump() ?? []).filter((t) => !f || t.threadState === f);
  });

  readonly memorie = computed(() => {
    const g = (k: string) => this.metrics().gauges?.[k]?.value;
    return [
      { etichetta: 'metrics.jvm.memory.total', usato: g('jvm.memory.total.used'), massimo: g('jvm.memory.total.max') },
      { etichetta: 'metrics.jvm.memory.heap', usato: g('jvm.memory.heap.used'), massimo: g('jvm.memory.heap.max') },
      { etichetta: 'metrics.jvm.memory.nonheap', usato: g('jvm.memory.non-heap.used'), massimo: g('jvm.memory.non-heap.committed') },
    ];
  });

  readonly threads = computed(() => {
    const g = (k: string) => this.metrics().gauges?.[k]?.value;
    const totale = g('jvm.threads.count');
    return {
      totale,
      righe: [
        { etichetta: 'metrics.jvm.threads.runnable', valore: g('jvm.threads.runnable.count') },
        { etichetta: 'metrics.jvm.threads.timedwaiting', valore: g('jvm.threads.timed_waiting.count') },
        { etichetta: 'metrics.jvm.threads.waiting', valore: g('jvm.threads.waiting.count') },
        { etichetta: 'metrics.jvm.threads.blocked', valore: g('jvm.threads.blocked.count') },
      ],
    };
  });

  readonly gc = computed(() => {
    const g = (k: string) => this.metrics().gauges?.[k]?.value;
    return [
      { etichetta: 'metrics.jvm.gc.marksweepcount', valore: g('jvm.garbage.PS-MarkSweep.count') },
      { etichetta: 'metrics.jvm.gc.marksweeptime', valore: g('jvm.garbage.PS-MarkSweep.time') },
      { etichetta: 'metrics.jvm.gc.scavengecount', valore: g('jvm.garbage.PS-Scavenge.count') },
      { etichetta: 'metrics.jvm.gc.scavengetime', valore: g('jvm.garbage.PS-Scavenge.time') },
    ];
  });

  readonly http = computed(() => {
    const m = this.metrics();
    const totale = m.timers?.[`${FILTRO_HTTP}.requests`]?.count;
    const codice = (etichetta: string, chiave: string) => ({ etichetta, v: m.meters?.[`${FILTRO_HTTP}.responseCodes.${chiave}`] ?? {} });
    return {
      attive: m.counters?.[`${FILTRO_HTTP}.activeRequests`]?.count,
      totale,
      codici: [
        codice('metrics.jvm.http.code.ok', 'ok'),
        codice('metrics.jvm.http.code.notfound', 'notFound'),
        codice('metrics.jvm.http.code.servererror', 'serverError'),
      ],
    };
  });

  readonly datasource = computed(() => {
    const m = this.metrics();
    const totali = m.gauges?.[`${POOL}.TotalConnections`]?.value ?? 0;
    return { attive: m.gauges?.[`${POOL}.ActiveConnections`]?.value ?? 0, totali, uso: m.histograms?.[`${POOL}.Usage`] ?? {} };
  });

  ngOnInit(): void {
    this.refresh();
  }

  refresh(): void {
    this.updatingMetrics.set(true);
    this.service.metriche().subscribe({
      next: (m) => {
        this.metrics.set(m ?? {});
        this.updatingMetrics.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.metrics.set(err.error && typeof err.error === 'object' ? err.error : {});
        this.updatingMetrics.set(false);
      },
    });
  }

  caricaThreadDump(): void {
    this.service.threadDump().subscribe((data) => {
      this.threadDumpFilter.set(null);
      this.threadDump.set(Array.isArray(data) ? data : Object.values(data ?? {}));
    });
  }

  chiudiThreadDump(): void {
    this.threadDump.set(null);
  }

  toggleStack(i: number): void {
    this.stackAperti.update((s) => {
      const n = new Set(s);
      if (n.has(i)) {
        n.delete(i);
      } else {
        n.add(i);
      }
      return n;
    });
  }

  percentuale(parte?: number, totale?: number): number {
    return parte != null && totale ? (parte * 100) / totale : 0;
  }

  mb(v?: number): string {
    return v == null ? '' : numero(v / 1000000);
  }

  ms(v?: number): string {
    return v == null ? '' : numero(v * 1000);
  }

  stack(t: ThreadInfo): string {
    return (t.stackTrace ?? []).map((s) => `${s.className}.${s.methodName}(${s.fileName}:${s.lineNumber})`).join('\n');
  }
}
