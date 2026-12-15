import { fromServerDate, toServerDate } from './date-server';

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
