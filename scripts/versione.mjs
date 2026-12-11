#!/usr/bin/env node
/**
 * Versione del frontend allineata a quella di Maven (pom.xml, <version> del progetto).
 *   node scripts/versione.mjs           controlla e termina con errore se package.json e' diverso
 *   node scripts/versione.mjs --allinea scrive in package.json e package-lock.json la versione del pom
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const radice = join(dirname(fileURLToPath(import.meta.url)), '..');

function versionePom() {
  const pom = readFileSync(join(radice, 'pom.xml'), 'utf8')
    // il <parent> ha una sua <version>: si guarda solo cio' che viene dopo
    .replace(/<parent>[\s\S]*?<\/parent>/, '');
  const m = /<artifactId>[^<]+<\/artifactId>\s*<version>([^<]+)<\/version>/.exec(pom);
  if (!m) throw new Error('versione del progetto non trovata in pom.xml');
  return m[1].trim();
}

function aggiorna(file, versione) {
  const percorso = join(radice, file);
  const testo = readFileSync(percorso, 'utf8');
  const json = JSON.parse(testo);
  json.version = versione;
  if (json.packages?.['']) json.packages[''].version = versione;
  writeFileSync(percorso, JSON.stringify(json, null, 2) + (testo.endsWith('\n') ? '\n' : ''));
}

const pom = versionePom();
const pkg = JSON.parse(readFileSync(join(radice, 'package.json'), 'utf8')).version;

if (process.argv.includes('--allinea')) {
  aggiorna('package.json', pom);
  aggiorna('package-lock.json', pom);
  console.log(`package.json e package-lock.json: ${pkg} -> ${pom}`);
} else if (pkg !== pom) {
  console.error(`Versione diversa: package.json ${pkg}, pom.xml ${pom}. Allineare con: npm run versione:allinea`);
  process.exit(1);
} else {
  console.log(`Versione allineata: ${pom}`);
}
