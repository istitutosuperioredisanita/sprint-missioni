import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ExcelExportService } from './excel-export.service';

describe('ExcelExportService', () => {
  let excel: ExcelExportService;
  let ctrl: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    excel = TestBed.inject(ExcelExportService);
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => ctrl.verify());

  const parti = (d: Date | null) => d && [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()];

  it('toDate: tutti i formati che arrivano dal backend', () => {
    expect(parti(excel.toDate('05/03/2026'))).toEqual([2026, 3, 5, 0, 0, 0]);
    expect(parti(excel.toDate('05/03/2026 14:30'))).toEqual([2026, 3, 5, 14, 30, 0]);
    expect(parti(excel.toDate('5/3/2026T08:05:09'))).toEqual([2026, 3, 5, 8, 5, 9]);
    expect(parti(excel.toDate('2026-03-05'))).toEqual([2026, 3, 5, 0, 0, 0]);
    expect(parti(excel.toDate([2026, 3, 5, 10, 20]))).toEqual([2026, 3, 5, 10, 20, 0]);
    expect(parti(excel.toDate([2026]))).toEqual([2026, 1, 1, 0, 0, 0]);
    const d = new Date(2026, 2, 5, 1, 2, 3);
    expect(excel.toDate(d)).toBe(d);
    expect(parti(excel.toDate(d.getTime()))).toEqual([2026, 3, 5, 1, 2, 3]);
    expect(excel.toDate(new Date(2026, 2, 5).toISOString() + '[Europe/Rome]')?.getTime()).toBe(new Date(2026, 2, 5).getTime());
  });

  it('toDate: vuoti e testo non valido sono null', () => {
    expect(excel.toDate(null)).toBeNull();
    expect(excel.toDate(undefined)).toBeNull();
    expect(excel.toDate('')).toBeNull();
    expect(excel.toDate('domani')).toBeNull();
  });

  it('nominativi: prima le persone note, poi api/account-info una volta sola per uid (cache)', async () => {
    const prima = excel.nominativi(['a', 'b', 'b', 'c', ''], [{ uid: 'a', cognome: 'Rossi', nome: 'Mario' }]);
    ctrl.expectOne((r) => r.url === 'api/account-info' && r.params.get('username') === 'b').flush({ cognome: 'Bianchi', nome: 'Anna' });
    ctrl.expectOne((r) => r.url === 'api/account-info' && r.params.get('username') === 'c').flush(null, { status: 404, statusText: 'x' });
    expect(await prima).toEqual({ a: 'Rossi Mario', b: 'Bianchi Anna', c: null });
    // seconda volta: a e b dalla cache, c si richiede di nuovo
    const seconda = excel.nominativi(['a', 'b', 'c']);
    ctrl.expectOne((r) => r.params.get('username') === 'c').flush({ cognome: 'Verdi' });
    expect(await seconda).toEqual({ a: 'Rossi Mario', b: 'Bianchi Anna', c: 'Verdi' });
  });

  it('export: stato colorato come il chip, testo ripulito, righe a capo senza altezza fissa', async () => {
    let blob: Blob | null = null;
    const crea = vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => {
      blob = b as Blob;
      return 'blob:x';
    });
    const revoca = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const righe = [
      { stato: 'Definitivo', tono: 'ok' as const, oggetto: 'breve ' },
      { stato: 'Inserito', tono: 'neutro' as const, oggetto: 'un oggetto molto lungo che va sicuramente a capo nella colonna stretta' },
    ];
    await excel.export('prova', 'Foglio', [
      { header: 'Stato', value: (r) => r.stato, tono: (r) => r.tono },
      { header: 'Oggetto', value: (r) => r.oggetto, maxWidth: 20 },
    ], righe, { title: 'Titolo' });
    const ExcelJS = await import('exceljs');
    const wb = new ((ExcelJS as unknown as { default?: typeof ExcelJS }).default ?? ExcelJS).Workbook();
    await wb.xlsx.load(await blob!.arrayBuffer());
    const foglio = wb.worksheets[0];
    const stato = foglio.getRow(4).getCell(1);
    expect((stato.fill as { fgColor: { argb: string } }).fgColor.argb).toBe('FFD9F2E6');
    expect(stato.font.color?.argb).toBe('FF004D33');
    expect(foglio.getRow(4).getCell(2).value).toBe('breve');
    expect(foglio.getRow(4).height).toBe(18);
    expect(foglio.getRow(5).height).toBeUndefined();
    expect((foglio.getRow(3).getCell(1).fill as { fgColor: { argb: string } }).fgColor.argb).toBe('FF0066CC');
    crea.mockRestore();
    revoca.mockRestore();
    clic.mockRestore();
  });
});
