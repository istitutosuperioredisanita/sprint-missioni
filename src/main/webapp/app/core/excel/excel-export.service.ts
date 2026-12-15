import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import type { Alignment, Border, CellValue, Fill } from 'exceljs';

import type { TonoStato } from '../../shared/stato-documento/stato-documento';
import { limitaConcorrenza } from '../http/limita-concorrenza';

/** Modulo ExcelJS caricato con l'import dinamico. */
type ModuloExcelJS = typeof import('exceljs');

/**
 * Colonna del foglio: intestazione, valore per riga, larghezza massima, solo data, allineamento
 * e, per le colonne di stato, il tono (cella colorata come il chip dello stato nell'elenco).
 */
export interface ColonnaExcel<T> {
  header: string;
  value: (row: T) => unknown;
  maxWidth?: number;
  dateOnly?: boolean;
  align?: 'left' | 'center' | 'right';
  tono?: (row: T) => TonoStato;
}

// colori di Bootstrap Italia, gli stessi dell'applicazione
const COLORE_PRIMARIO = 'FF0066CC'; // blu primario
const COLORE_TITOLO = 'FF003366'; // blu scuro
const COLORE_RIGA_ALTERNA = 'FFF5F9FD'; // azzurro molto chiaro
const COLORE_BORDO = 'FFD9DADB'; // grigio chiaro
const COLORE_SOTTOTITOLO = 'FF5D7083'; // grigio dei testi secondari
const COLORE_TESTO = 'FF1A1A1A';
// sfondo e testo dei chip di stato (stato-chip.component)
const COLORI_TONO: Record<TonoStato, { sfondo: string; testo: string }> = {
  confermato: { sfondo: 'FFE6F2FF', testo: 'FF003366' },
  attesa: { sfondo: 'FFFFF1CC', testo: 'FF4A3500' },
  ok: { sfondo: 'FFD9F2E6', testo: 'FF004D33' },
  errore: { sfondo: 'FFFFE5E9', testo: 'FF6B0014' },
  neutro: { sfondo: 'FFEBEEF0', testo: 'FF33475B' },
};
// spazio per la freccia del filtro
const MARGINE_FILTRO = 3;
const LARGHEZZA_MASSIMA = 50;

// ExcelJS scrive in UTC
function toExcelDate(d: Date): Date {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()));
}

function intestazioneSuDueRighe(testo: string): string {
  const parole = testo.split(/\s+/);
  if (testo.length <= 12 || parole.length < 2) {
    return testo;
  }
  let migliore = 1;
  let lunghezzaMigliore = testo.length;
  for (let i = 1; i < parole.length; i++) {
    const lunghezza = Math.max(parole.slice(0, i).join(' ').length, parole.slice(i).join(' ').length);
    if (lunghezza < lunghezzaMigliore) {
      lunghezzaMigliore = lunghezza;
      migliore = i;
    }
  }
  return parole.slice(0, migliore).join(' ') + '\n' + parole.slice(migliore).join(' ');
}

function lunghezzaRigaIntestazione(testo: string): number {
  return Math.max(...intestazioneSuDueRighe(testo).split('\n').map((riga) => riga.length));
}

function pulisciIntestazione(testo: unknown): string {
  return String(testo || '').replace(/\s*\*\s*$/, '');
}

function larghezzaMinimaColonna(col: ColonnaExcel<unknown>): number {
  return Math.ceil(lunghezzaRigaIntestazione(pulisciIntestazione(col.header)) * 1.15) + 2 * MARGINE_FILTRO;
}

function lunghezzaValore(value: unknown, col: ColonnaExcel<unknown>): number {
  if (value === null || value === undefined) {
    return 0;
  }
  if (value instanceof Date) {
    return col.dateOnly ? 10 : 16;
  }
  return Math.max(...String(value).split('\n').map((riga) => riga.length));
}

function righeTesto(value: unknown, larghezza: number): number {
  if (typeof value !== 'string' || !value) {
    return 1;
  }
  // la larghezza di colonna e' in caratteri: meno il margine, tanti caratteri stanno su una riga
  const caratteriPerRiga = Math.max(1, larghezza - 2);
  return value.split('\n').reduce((totale, riga) => totale + Math.max(1, Math.ceil(riga.length / caratteriPerRiga)), 0);
}

function download(buffer: ArrayBuffer, fileName: string): void {
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 0);
}

/**
 * Export degli elenchi in xlsx con ExcelJS (caricato solo al primo export).
 * Foglio con titolo, sottotitolo, intestazione blu su due righe,
 * righe alterne, filtri, date in formato italiano, larghezze calcolate sul contenuto.
 */
@Injectable({ providedIn: 'root' })
export class ExcelExportService {
  private readonly http = inject(HttpClient);
  private caricamento: Promise<ModuloExcelJS> | null = null;
  private readonly cacheNominativi: Record<string, string> = {};
  // una richiesta api/account-info per ogni utente senza nome: al massimo 4 alla volta
  private readonly codaNominativi = limitaConcorrenza(4);

  /**
   * Scarica ExcelJS in anticipo, quando il browser e' libero (es. appena compare un elenco), cosi' il clic su
   * "Esporta Excel" non deve aspettare il download della libreria.
   */
  precarica(): void {
    if (this.caricamento) return;
    const avvia = () => void this.loadExcelJS().catch(() => undefined);
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(avvia, { timeout: 5000 });
    else setTimeout(avvia, 2000);
  }

  /** ExcelJS come chunk separato della build, scaricato al primo export (import dinamico). */
  private loadExcelJS(): Promise<ModuloExcelJS> {
    if (!this.caricamento) {
      this.caricamento = import('exceljs')
        // il pacchetto e' CommonJS: a seconda del bundler le classi sono in default o nel modulo stesso
        .then((m) => (m as ModuloExcelJS & { default?: ModuloExcelJS }).default ?? m)
        .catch(() => {
          this.caricamento = null;
          throw new Error('Impossibile caricare la libreria ExcelJS');
        });
    }
    return this.caricamento;
  }

  /** Valore in Date: Date, millisecondi, [anno, mese, giorno, ...], gg/mm/aaaa [hh:mm[:ss]], aaaa-mm-gg o ISO. */
  toDate(value: unknown): Date | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    let d: Date;
    if (value instanceof Date) {
      d = value;
    } else if (typeof value === 'number') {
      d = new Date(value);
    } else if (Array.isArray(value)) {
      d = new Date(value[0], (value[1] || 1) - 1, value[2] || 1, value[3] || 0, value[4] || 0, value[5] || 0);
    } else {
      const s = String(value).trim();
      const it = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
      const isoData = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
      if (it) {
        d = new Date(+it[3], +it[2] - 1, +it[1], +(it[4] || 0), +(it[5] || 0), +(it[6] || 0));
      } else if (isoData) {
        d = new Date(+isoData[1], +isoData[2] - 1, +isoData[3]);
      } else {
        d = new Date(s.replace(/\[[^\]]*\]$/, ''));
      }
    }
    return isNaN(d.getTime()) ? null : d;
  }

  /** "Cognome Nome" per uid: dalle persone gia' note, altrimenti da api/account-info (con cache). */
  nominativi(uids: string[], personeNote?: { uid?: string; cognome?: string | null; nome?: string | null }[]): Promise<Record<string, string | null>> {
    // la libreria si scarica mentre si cercano i nomi, non dopo
    void this.loadExcelJS().catch(() => undefined);
    const risultato: Record<string, string | null> = {};
    const daCercare: string[] = [];
    (personeNote || []).forEach((p) => {
      if (p && p.uid && (p.cognome || p.nome)) {
        this.cacheNominativi[p.uid] = [p.cognome, p.nome].filter(Boolean).join(' ');
      }
    });
    (uids || []).forEach((uid) => {
      if (!uid || Object.prototype.hasOwnProperty.call(risultato, uid)) {
        return;
      }
      if (this.cacheNominativi[uid]) {
        risultato[uid] = this.cacheNominativi[uid];
      } else {
        risultato[uid] = null;
        daCercare.push(uid);
      }
    });
    const richieste = daCercare.map((uid) =>
      this.codaNominativi(() =>
        firstValueFrom(this.http.get<{ cognome?: string; nome?: string } | null>('api/account-info', { params: { username: uid } })),
      ).then(
        (p) => {
          if (p && (p.cognome || p.nome)) {
            this.cacheNominativi[uid] = [p.cognome, p.nome].filter(Boolean).join(' ');
            risultato[uid] = this.cacheNominativi[uid];
          }
        },
        () => undefined,
      ),
    );
    return Promise.all(richieste).then(() => risultato);
  }

  export<T>(fileName: string, sheetName: string, columns: ColonnaExcel<T>[], rows: T[], options: { title?: string; subtitle?: string } = {}): Promise<void> {
    rows = rows || [];
    options = options || {};
    let name = fileName || 'export';
    if (!/\.xlsx$/i.test(name)) {
      name += '.xlsx';
    }
    const safeSheet = (sheetName || 'Foglio1').replace(/[\\/?*[\]:]/g, '').substring(0, 31);
    const colonne = columns as ColonnaExcel<unknown>[];

    return this.loadExcelJS()
      .then((ExcelJS) => {
        const workbook = new ExcelJS.Workbook();
        workbook.creator = 'Missioni';
        workbook.created = new Date();
        workbook.title = options.title || safeSheet;
        const carattere = { name: 'Calibri', size: 10, color: { argb: COLORE_TESTO } };

        const righeTitolo = (options.title ? 1 : 0) + (options.subtitle ? 1 : 0);
        const rigaIntestazione = righeTitolo > 0 ? righeTitolo + 2 : 1;
        const numeroColonne = Math.max(1, columns.length);

        const sheet = workbook.addWorksheet(safeSheet, {
          views: [{ state: 'frozen', ySplit: rigaIntestazione, showGridLines: false }],
          pageSetup: {
            paperSize: 9, // A4
            orientation: 'landscape',
            fitToPage: true,
            fitToWidth: 1,
            fitToHeight: 0,
            printTitlesRow: rigaIntestazione + ':' + rigaIntestazione,
            margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 },
          },
          headerFooter: {
            oddFooter: '&L' + (options.title || safeSheet) + '&RPagina &P di &N',
          },
        });

        const valori = rows.map((row) =>
          colonne.map((col) => {
            let value: unknown;
            try {
              value = col.value(row);
            } catch {
              value = null;
            }
            if (value instanceof Date) {
              return isNaN(value.getTime()) ? null : value;
            }
            if (typeof value === 'string') {
              value = value.trim();
            }
            return value === undefined || value === '' ? null : value;
          }),
        );

        const larghezze = colonne.map((col, i) => {
          const massimo = col.maxWidth || LARGHEZZA_MASSIMA;
          let contenuto = 0;
          valori.forEach((riga) => {
            contenuto = Math.max(contenuto, lunghezzaValore(riga[i], col));
          });
          const larghezza = Math.min(massimo, Math.ceil(contenuto * 1.1) + 2);
          return Math.max(larghezzaMinimaColonna(col), larghezza);
        });

        sheet.columns = colonne.map((_col, i) => ({ key: 'c' + i, width: larghezze[i] }));

        if (options.title) {
          const rigaTitolo = sheet.getRow(1);
          rigaTitolo.getCell(1).value = options.title;
          rigaTitolo.getCell(1).font = { name: 'Calibri', bold: true, size: 16, color: { argb: COLORE_TITOLO } };
          rigaTitolo.getCell(1).alignment = { vertical: 'middle' };
          rigaTitolo.height = 26;
          sheet.mergeCells(1, 1, 1, numeroColonne);
        }
        if (options.subtitle) {
          const n = options.title ? 2 : 1;
          sheet.getRow(n).getCell(1).value = options.subtitle;
          sheet.getRow(n).getCell(1).font = { name: 'Calibri', size: 10, color: { argb: COLORE_SOTTOTITOLO } };
          sheet.mergeCells(n, 1, n, numeroColonne);
        }

        const bordo: Partial<Border> = { style: 'thin', color: { argb: COLORE_BORDO } };
        const bordoIntestazione: Partial<Border> = { style: 'thin', color: { argb: COLORE_PRIMARIO } };
        const intestazione = sheet.getRow(rigaIntestazione);
        // due righe solo se almeno un'intestazione va a capo
        const suDueRighe = colonne.some((col) => intestazioneSuDueRighe(pulisciIntestazione(col.header)).includes('\n'));
        intestazione.height = suDueRighe ? 30 : 20;
        colonne.forEach((col, i) => {
          const cell = intestazione.getCell(i + 1);
          cell.value = intestazioneSuDueRighe(pulisciIntestazione(col.header));
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORE_PRIMARIO } };
          cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
          cell.border = { top: bordoIntestazione, left: bordoIntestazione, bottom: bordoIntestazione, right: bordoIntestazione };
        });

        // stili condivisi fra le celle (prima un oggetto nuovo per ogni cella): stesso foglio, meno lavoro e memoria
        const bordi = { top: bordo, left: bordo, bottom: bordo, right: bordo };
        const rigaAlterna: Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORE_RIGA_ALTERNA } };
        const allineamenti: Partial<Record<Alignment['horizontal'], Partial<Alignment>>> = {};
        const allinea = (orizzontale: Alignment['horizontal']): Partial<Alignment> =>
          (allineamenti[orizzontale] ??= { vertical: 'middle', horizontal: orizzontale, wrapText: true, ...(orizzontale === 'left' ? { indent: 1 } : {}) });
        // celle di stato: sfondo e testo del chip, uno stile per tono
        const stiliTono: Partial<Record<TonoStato, { fill: Fill; font: typeof carattere & { bold: boolean } }>> = {};
        const stileTono = (tono: TonoStato) =>
          (stiliTono[tono] ??= {
            fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORI_TONO[tono].sfondo } },
            font: { ...carattere, bold: true, color: { argb: COLORI_TONO[tono].testo } },
          });

        valori.forEach((riga, indice) => {
          const excelRow = sheet.getRow(rigaIntestazione + 1 + indice);
          const riga0 = rows[indice];
          let righeMassime = 1;
          colonne.forEach((col, i) => {
            let value = riga[i];
            righeMassime = Math.max(righeMassime, righeTesto(value, larghezze[i]));
            if (value instanceof Date) {
              value = toExcelDate(value);
            }
            const cell = excelRow.getCell(i + 1);
            cell.value = value as CellValue;
            const isData = value instanceof Date;
            if (isData) {
              cell.numFmt = col.dateOnly ? 'dd/mm/yyyy' : 'dd/mm/yyyy hh:mm';
            }
            const allineamento = col.align || (isData || col.dateOnly || typeof value === 'number' ? 'center' : 'left');
            cell.alignment = allinea(allineamento);
            cell.border = bordi;
            cell.font = carattere;
            let tono: TonoStato | null = null;
            if (col.tono && value !== null) {
              try {
                tono = col.tono(riga0);
              } catch {
                tono = null;
              }
            }
            if (tono) {
              const stile = stileTono(tono);
              cell.fill = stile.fill;
              cell.font = stile.font;
            } else if (indice % 2 === 1) {
              cell.fill = rigaAlterna;
            }
          });
          // le righe che vanno a capo restano senza altezza: Excel e LibreOffice le adattano al testo
          if (righeMassime === 1) {
            excelRow.height = 18;
          }
        });

        if (columns.length > 0) {
          sheet.autoFilter = {
            from: { row: rigaIntestazione, column: 1 },
            to: { row: rigaIntestazione + rows.length, column: columns.length },
          };
        }

        return workbook.xlsx.writeBuffer();
      })
      .then((buffer) => download(buffer as ArrayBuffer, name));
  }
}
