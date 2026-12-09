import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Guardia: i testi tradotti che contengono tag HTML (o entità come &egrave;) vanno mostrati con [innerHTML],
 * altrimenti a schermo comparirebbero i tag ("<strong>Accesso Fallito!</strong>") invece del grassetto.
 */
const radice = join(__dirname, '..', 'src/main/webapp');

function chiaviConHtml(file: string): string[] {
  const out: string[] = [];
  const visita = (o: Record<string, unknown>, p: string): void => {
    for (const [k, v] of Object.entries(o)) {
      const q = p ? `${p}.${k}` : k;
      if (v && typeof v === 'object') visita(v as Record<string, unknown>, q);
      else if (typeof v === 'string' && /<[a-z/][^>]*>|&[a-z#0-9]+;/i.test(v)) out.push(q);
    }
  };
  visita(JSON.parse(readFileSync(join(radice, 'i18n', file), 'utf8').replace(/^﻿/, '')), '');
  return out;
}

function sorgenti(dir: string): string[] {
  return readdirSync(dir).flatMap((n: string) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return sorgenti(p);
    return /\.(html|ts)$/.test(n) && !n.endsWith('.spec.ts') ? [p] : [];
  });
}

test.describe('testi tradotti con HTML', () => {
  const chiavi = [...new Set([...chiaviConHtml('it.json'), ...chiaviConHtml('en.json')])];
  const file = sorgenti(join(radice, 'app')).map((p) => ({ p, testo: readFileSync(p, 'utf8') }));

  test('ci sono chiavi con HTML da controllare', () => {
    expect(chiavi.length).toBeGreaterThan(0);
  });

  test('nessuna chiave con HTML è mostrata come testo semplice ({{ }}) o in un attributo', () => {
    const errori: string[] = [];
    for (const k of chiavi) {
      const esc = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const interpolata = new RegExp(`\\{\\{[^}]*'${esc}'[^}]*\\|\\s*translate[^}]*\\}\\}`);
      const attributo = new RegExp(`(?<!\\[innerHTML\\])=\\s*"[^"]*'${esc}'\\s*\\|\\s*translate`);
      const istantanea = new RegExp(`instant\\(\\s*'${esc}'`);
      for (const { p, testo } of file) {
        for (const r of [interpolata, attributo, istantanea]) {
          const m = r.exec(testo);
          if (m && !/\[innerHTML\]\s*=\s*"$/.test(testo.slice(Math.max(0, m.index - 40), m.index + 1))) {
            errori.push(`${k} in ${p.slice(radice.length)}: ${m[0]}`);
          }
        }
      }
    }
    expect(errori).toEqual([]);
  });

  test('le traduzioni con chiave calcolata sono mostrate con [innerHTML]', () => {
    const variabili = file.flatMap(({ p, testo }) =>
      [...testo.matchAll(/\{\{((?:[^}']|'[^']*')*)\|\s*translate[^}]*\}\}/g)]
        .filter((m) => !/^\s*'[^']*'\s*$/.test(m[1]))
        .map((m) => `${p.slice(radice.length)}: ${m[0]}`),
    );
    expect(variabili).toEqual([]);
  });
});
