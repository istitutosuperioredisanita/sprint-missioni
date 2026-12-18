import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';

import { DataItPipe, DateService, DateUtils, formattaData, leggiData } from './date-utils.service';
import { fromServerDate, toServerDate, tempoRelativo } from './date';

describe('date da e per il server', () => {
  const giorno = (d: Date | null) => d && [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours()];

  it('fromServerDate: array, ISO e millisecondi diventano date locali senza ora', () => {
    expect(giorno(fromServerDate([2026, 7, 14, 10, 30]))).toEqual([2026, 7, 14, 0]);
    expect(giorno(fromServerDate('2026-07-14T22:30:00'))).toEqual([2026, 7, 14, 0]);
    expect(giorno(fromServerDate(new Date(2026, 6, 14, 18).getTime()))).toEqual([2026, 7, 14, 0]);
    expect(fromServerDate('14/07/2026')).toBeNull();
    expect(fromServerDate(undefined)).toBeNull();
  });

  it('toServerDate: aaaa-mm-ggT00:00:00 senza fuso', () => {
    expect(toServerDate(new Date(2026, 0, 2, 23, 59))).toBe('2026-01-02T00:00:00');
    expect(toServerDate(null)).toBeNull();
  });
});

describe('tempoRelativo', () => {
  const adesso = new Date(2026, 11, 17, 12, 0, 0).getTime();
  const fa = (secondi: number) => new Date(adesso - secondi * 1000);

  it('sceglie l\'unita\' piu\' adatta, nella lingua indicata', () => {
    expect(tempoRelativo(fa(10), 'it', adesso)).toBe('10 secondi fa');
    expect(tempoRelativo(fa(3 * 3600), 'it', adesso)).toBe('3 ore fa');
    expect(tempoRelativo(fa(86400), 'it', adesso)).toBe('ieri');
    expect(tempoRelativo(fa(5 * 86400), 'it', adesso)).toBe('5 giorni fa');
    expect(tempoRelativo(fa(90 * 86400), 'it', adesso)).toBe('3 mesi fa');
    expect(tempoRelativo(fa(2 * 365 * 86400), 'it', adesso)).toBe('2 anni fa');
    expect(tempoRelativo(fa(5 * 86400), 'en', adesso)).toBe('5 days ago');
  });

  it('senza data valida restituisce una stringa vuota', () => {
    expect(tempoRelativo(null, 'it', adesso)).toBe('');
    expect(tempoRelativo('non una data', 'it', adesso)).toBe('');
  });
});

describe('formattaData', () => {
  it('senza valore restituisce undefined', () => {
    expect(formattaData(null, 'dd/MM/yyyy')).toBeUndefined();
    expect(formattaData(undefined, 'dd/MM/yyyy')).toBeUndefined();
    expect(formattaData('', 'dd/MM/yyyy')).toBeUndefined();
  });

  it('Date, millisecondi e testo ISO', () => {
    const d = new Date(2026, 0, 5, 9, 7);
    expect(formattaData(d, 'dd/MM/yyyy')).toBe('05/01/2026');
    expect(formattaData(d, 'dd/MM/yyyy HH:mm')).toBe('05/01/2026 09:07');
    expect(formattaData(d.getTime(), 'dd/MM/yyyy HH:mm')).toBe('05/01/2026 09:07');
    expect(formattaData(new Date(2026, 11, 31, 23, 59).toISOString(), 'dd/MM/yyyy HH:mm')).toBe('31/12/2026 23:59');
  });

  it('aaaa-mm-gg senza ora e\' una data locale (non mezzanotte UTC)', () => {
    expect(formattaData('2026-03-01', 'dd/MM/yyyy HH:mm')).toBe('01/03/2026 00:00');
  });

  it('testo non riconosciuto restituito cosi\' com\'e\'', () => {
    expect(formattaData('non una data', 'dd/MM/yyyy')).toBe('non una data');
  });
});

describe('DateUtils', () => {
  const du = new DateUtils();

  it('gg/mm/aaaa dal server in Date locale e ritorno', () => {
    const d = du.convertLocalDateFromServer('07/02/2026')!;
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 1, 7]);
    expect(du.convertLocalDateToServer(d)).toBe('07/02/2026');
    expect(du.convertLocalDateTimeToServer(new Date(2026, 1, 7, 14, 30))).toBe('07/02/2026 14:30');
  });

  it('valori vuoti restano null', () => {
    expect(du.convertLocalDateFromServer(null)).toBeNull();
    expect(du.convertLocalDateToServer(undefined)).toBeNull();
    expect(du.convertLocalDateTimeToServer(null)).toBeNull();
    expect(du.convertDateTimeFromServer(null)).toBeNull();
    expect(du.dateformat()).toBe('dd/MM/yyyy');
  });
});

describe('DateService.today', () => {
  it('legge api/rest/date/today togliendo le virgolette', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const oggi = TestBed.inject(DateService).today();
    http.expectOne('api/rest/date/today').flush('"2026-04-10T08:00:00"');
    const d = (await oggi)!;
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 3, 10]);
    http.verify();
  });
});

describe('DataItPipe', () => {
  const pipe = new DataItPipe();
  it('formatta le date e non lancia mai eccezioni', () => {
    expect(pipe.transform('2026-03-01', 'dd/MM/yyyy')).toBe('01/03/2026');
    expect(pipe.transform('2026-03-01T09:07:05', 'dd/MM/yyyy HH:mm:ss')).toBe('01/03/2026 09:07:05');
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform('')).toBe('');
    expect(pipe.transform('data non valida')).toBe('data non valida');
    expect(pipe.transform({})).toBe('');
  });
});

describe('date del server in "gg/mm/aaaa" (LocalDate di MyObjectMapperProvider)', () => {
  it('giorno e mese non si invertono, anche con giorno > 12', () => {
    expect(formattaData('03/12/2026', 'dd/MM/yyyy')).toBe('03/12/2026');
    expect(formattaData('28/11/2026', 'dd/MM/yyyy')).toBe('28/11/2026');
    expect(formattaData('28/11/2026 09:05', 'dd/MM/yyyy HH:mm')).toBe('28/11/2026 09:05');
    expect(leggiData('03/12/2026')).toEqual(new Date(2026, 11, 3));
    expect(leggiData('28/11/2026')!.getTime()).toBeGreaterThan(leggiData('03/11/2026')!.getTime());
  });
  it('valori non validi: null in lettura, testo invariato in visualizzazione', () => {
    expect(leggiData('non e una data')).toBeNull();
    expect(leggiData({})).toBeNull();
    expect(formattaData('non e una data', 'dd/MM/yyyy')).toBe('non e una data');
    expect(new DataItPipe().transform('31/12/2026', 'dd/MM/yyyy')).toBe('31/12/2026');
  });
});
