import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { DataItPipe, DateService, DateUtils, formattaData, leggiData } from './date-utils.service';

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
