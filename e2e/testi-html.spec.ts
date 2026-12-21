import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Guardia: le traduzioni sono testo semplice (niente tag HTML né entità come &egrave;) e si mostrano con
 * l'interpolazione {{ }}. La formattazione (grassetto, a capo, link) sta nei template e nel CSS, non nei file i18n.
 * [innerHTML] resta solo dove il contenuto è HTML per natura: note di rilascio (markdown convertito), messaggio
 * della home e testi di dialog e notifiche che possono arrivare dal server.
 */
const radice = join(__dirname, '..', 'src/main/webapp');

/** File che possono usare [innerHTML], con il motivo. */
const INNER_HTML_AMMESSO: Record<string, string> = {
  'app/features/release-notes/release-notes.component.ts': 'markdown del changelog convertito in HTML',
  'app/features/assistente/assistente.component.html': 'risposte dell\'assistente in markdown convertite in HTML',
  'app/features/home/home.component.html': 'messaggio della home impostato dagli amministratori',
  'app/core/ui/messaggio-dialog.component.ts': 'messaggi di errore che possono arrivare dal server',
  'app/core/ui/notifica.component.ts': 'messaggi di esito che possono arrivare dal server',
  'app/core/ui/finestra.component.ts': 'titolo dei messaggi di errore, che puo\' arrivare dal server',
};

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

function piatto(file: string): Record<string, string> {
  const out: Record<string, string> = {};
  const visita = (o: Record<string, unknown>, p: string): void => {
    for (const [k, v] of Object.entries(o)) {
      const q = p ? `${p}.${k}` : k;
      if (v && typeof v === 'object') visita(v as Record<string, unknown>, q);
      else if (typeof v === 'string') out[q] = v;
    }
  };
  visita(JSON.parse(readFileSync(join(radice, 'i18n', file), 'utf8').replace(/^﻿/, '')), '');
  return out;
}

/** Testi uguali in it.json e en.json che vanno bene cosi': nomi propri, sigle e termini tecnici. */
const UGUALI_AMMESSI = new RegExp(
  '^(global\\.(title|menu\\.(home|faq|helpdesk|account\\.(password|apidocs))|form\\.email)|main\\.|footer$|faq\\.title|helpdesk\\.title|login\\.form\\.password|' +
    'missione\\.form\\.(gae|cdr)|assistente\\.pagine\\.faq$|ordine-missione-.*NB-title|tracker\\.table\\.userAgent|metrics\\..*\\.(id|ok|min|max|p\\d+)$|health\\.indicator\\.(db|mongo))',
);

function sorgenti(dir: string): string[] {
  return readdirSync(dir).flatMap((n: string) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return sorgenti(p);
    return /\.(html|ts)$/.test(n) && !n.endsWith('.spec.ts') ? [p] : [];
  });
}

test.describe('testi tradotti senza HTML', () => {
  const file = sorgenti(join(radice, 'app')).map((p) => ({
    rel: p.slice(radice.length + 1).replace(/\\/g, '/'),
    testo: readFileSync(p, 'utf8'),
  }));

  for (const lingua of ['it.json', 'en.json']) {
    test(`${lingua}: nessuna traduzione contiene tag HTML o entità`, () => {
      expect(chiaviConHtml(lingua)).toEqual([]);
    });
  }

  test('it.json: nessun testo è rimasto in inglese (uguale a en.json) salvo termini tecnici', () => {
    const it = piatto('it.json');
    const en = piatto('en.json');
    const uguali = Object.keys(it).filter((k) => it[k] === en[k] && /[a-z]{3}/i.test(it[k]) && !UGUALI_AMMESSI.test(k));
    expect(uguali).toEqual([]);
  });

  test('nessun [innerHTML] mostra una traduzione', () => {
    const errori = file.flatMap(({ rel, testo }) =>
      [...testo.matchAll(/\[innerHTML\]\s*=\s*"[^"]*\|\s*translate[^"]*"/g)].map((m) => `${rel}: ${m[0]}`),
    );
    expect(errori).toEqual([]);
  });

  test('[innerHTML] solo nei file ammessi', () => {
    const fuori = file
      .filter(({ testo }) => /\[innerHTML\]\s*=/.test(testo))
      .map(({ rel }) => rel)
      .filter((rel) => !(rel in INNER_HTML_AMMESSO));
    expect(fuori).toEqual([]);
  });
});
