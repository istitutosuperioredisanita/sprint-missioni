import { daAuditEvents, daConfigprops, daHealth, daLoggers, daMicrometer, FILTRO_HTTP, POOL, timer } from './amministrazione.service';

const misura = (stat: Record<string, number>) => ({ measurements: Object.entries(stat).map(([statistic, value]) => ({ statistic, value })) });

describe('amministrazione: risposte di Spring Boot 3 nella struttura delle pagine', () => {
  it('daHealth porta i componenti al primo livello con i dettagli', () => {
    expect(daHealth({ status: 'DOWN', components: { db: { status: 'UP', details: { database: 'Oracle' } }, mail: { status: 'DOWN', details: { error: 'x' } } } })).toEqual({
      status: 'DOWN',
      db: { status: 'UP', database: 'Oracle' },
      mail: { status: 'DOWN', error: 'x' },
    });
    expect(daHealth({ status: 'UP', db: { status: 'UP' } })).toEqual({ status: 'UP', db: { status: 'UP' } });
    expect(daHealth(null)).toEqual({});
  });

  it('daConfigprops appiattisce contexts → beans', () => {
    expect(daConfigprops({ contexts: { a: { beans: { x: { prefix: 'p', properties: {} } } } } })).toEqual([{ prefix: 'p', properties: {} }]);
  });

  it('daLoggers usa il livello effettivo', () => {
    expect(daLoggers({ loggers: { ROOT: { configuredLevel: 'INFO', effectiveLevel: 'INFO' }, a: { configuredLevel: null, effectiveLevel: 'WARN' } } })).toEqual([
      { name: 'ROOT', level: 'INFO' },
      { name: 'a', level: 'WARN' },
    ]);
  });

  it('daAuditEvents legge remoteAddress dai dettagli ed esclude gli eventi dopo la data finale', () => {
    const r = daAuditEvents(
      {
        events: [
          { timestamp: '2026-11-30T10:00:00Z', principal: 'admin', type: 'AUTHENTICATION_SUCCESS', data: { details: { remoteAddress: '10.0.0.1' } } },
          { timestamp: '2026-11-30T10:00:00Z', principal: 'x', type: 'AUTHENTICATION_FAILURE', data: { type: 'BadCredentialsException', message: 'Bad credentials' } },
          { timestamp: '2027-01-01T10:00:00Z', principal: 'dopo', type: 'X', data: {} },
        ],
      },
      '2026-12-01',
    );
    expect(r.map((e) => e.principal)).toEqual(['admin', 'x']);
    expect(r[0].data).toEqual({ message: undefined, remoteAddress: '10.0.0.1' });
    expect(r[1].data?.message).toBe('Bad credentials');
  });

  it('timer: media = tempo totale / conteggio', () => {
    expect(timer(misura({ COUNT: 4, TOTAL_TIME: 2, MAX: 1 }))).toEqual({ count: 4, mean: 0.5, max: 1 });
    expect(timer(null)).toEqual({ count: undefined, mean: undefined, max: undefined });
  });

  it('daMicrometer produce le chiavi Dropwizard lette dalla pagina Metrics', () => {
    const m = daMicrometer(
      {
        heapUsato: misura({ VALUE: 100 }),
        heapMax: misura({ VALUE: 400 }),
        nonHeapUsato: misura({ VALUE: 50 }),
        nonHeapCommitted: misura({ VALUE: 100 }),
        gcMajor: misura({ COUNT: 3, TOTAL_TIME: 0.25 }),
        uptime: misura({ VALUE: 10 }),
        http: misura({ COUNT: 20, TOTAL_TIME: 1 }),
        http200: misura({ COUNT: 15 }),
        poolAttive: misura({ VALUE: 2 }),
        poolTotali: misura({ VALUE: 10 }),
      },
      { 'uri|/api/x': misura({ COUNT: 2, TOTAL_TIME: 0.1 }), 'cacheHit|utenti': misura({ COUNT: 7 }) },
    );
    expect(m.gauges?.['jvm.memory.total.used']?.value).toBe(150);
    expect(m.gauges?.['jvm.memory.total.max']?.value).toBe(500);
    expect(m.gauges?.['jvm.garbage.PS-MarkSweep.time']?.value).toBe(250);
    expect(m.timers?.[`${FILTRO_HTTP}.requests`]?.count).toBe(20);
    expect(m.meters?.[`${FILTRO_HTTP}.responseCodes.ok`]).toEqual({ count: 15, mean_rate: 1.5 });
    expect(m.gauges?.[`${POOL}.TotalConnections`]?.value).toBe(10);
    expect(m.timers?.['web.rest /api/x']?.mean).toBeCloseTo(0.05);
    expect(m.gauges?.['net.sf.ehcache.Cache.utenti.hits']?.value).toBe(7);
    expect(m.timers?.['net.sf.ehcache.Cache.utenti.gets']).toEqual({});
  });
});
