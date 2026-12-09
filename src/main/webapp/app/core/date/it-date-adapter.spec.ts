import { TestBed } from '@angular/core/testing';
import { DateAdapter } from '@angular/material/core';

import { fromServerDate, itDateProviders, toServerDate } from './it-date-adapter';

describe('ItDateAdapter', () => {
  let adapter: DateAdapter<Date>;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: itDateProviders });
    adapter = TestBed.inject(DateAdapter<Date>);
  });

  it('legge gg/mm/aaaa, gg.mm.aa e gg-mm-aaaa', () => {
    const giorno = (d: Date | null) => d && [d.getFullYear(), d.getMonth() + 1, d.getDate()];
    expect(giorno(adapter.parse('05/03/2026', null))).toEqual([2026, 3, 5]);
    expect(giorno(adapter.parse(' 5.3.26 ', null))).toEqual([2026, 3, 5]);
    expect(giorno(adapter.parse('31-12-2026', null))).toEqual([2026, 12, 31]);
  });

  it('date inesistenti o testo non valido sono invalide; testo vuoto e\' null', () => {
    expect(adapter.isValid(adapter.parse('31/02/2026', null)!)).toBe(false);
    expect(adapter.isValid(adapter.parse('domani', null)!)).toBe(false);
    expect(adapter.parse('   ', null)).toBeNull();
  });

  it('scrive gg/mm/aaaa nel campo e la settimana parte dal lunedi\'', () => {
    expect(adapter.format(new Date(2026, 0, 9), { it: 'input' })).toBe('09/01/2026');
    expect(adapter.getFirstDayOfWeek()).toBe(1);
  });
});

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
