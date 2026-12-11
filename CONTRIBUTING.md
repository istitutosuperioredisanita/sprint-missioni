# Come contribuire al frontend

Regole pratiche per chi modifica il frontend Angular (`src/main/webapp`). Comandi e avvio in [README.md](README.md),
storia e scelte della migrazione in [MIGRAZIONE-ANGULAR.md](MIGRAZIONE-ANGULAR.md).

## Prima di aprire una pull request
```bash
npm run lint && npm run tipi:e2e && npm run test:coverage && npm run build && npm run e2e
```
La CI esegue gli stessi controlli: lint senza errori, copertura sopra le soglie di `angular.json`, build entro i limiti
di dimensione del bundle, tutti gli e2e verdi. Se una modifica alza la copertura, alza anche le soglie.

## Struttura
- `app/core/`: servizi senza interfaccia, uno per area (`auth`, `http`, `proxy`, `sessione`, `routing`, `i18n`,
  `excel`, `date`, `ui`, …) e i tipi condivisi in `core/modelli`. Niente componenti di pagina qui.
- `app/shared/`: componenti riusati da più pagine (selezioni con ricerca, menu, allegati, intestazione dei documenti).
- `app/features/<area>/`: le pagine, ognuna caricata a richiesta da `app/app.routes.ts` con `loadComponent`.
  La logica che non dipende dal template va in classi o funzioni a parte nella stessa cartella, con il proprio spec
  (esempi: `ordine-missione/pagina/catena-contabile.ts`, `mandato-anticipo.ts`).
- `e2e/`: test Playwright con backend simulato (`e2e/mock-backend.ts`); `e2e-backend/`: smoke test con il backend vero;
  `scripts/schermate/`: schermate per i confronti visivi (non sono test).

## Convenzioni
- **Componenti standalone e zoneless.** Stato in `signal`/`computed`, servizi con `inject()`, `input()`/`output()`
  al posto dei decoratori. Niente `zone.js`, niente `ChangeDetectorRef` per forzare l'aggiornamento.
- **Moduli con i signal forms** (`@angular/forms/signals`): niente `ngModel`, `FormsModule`, `ReactiveFormsModule`.
- **Interfaccia con Angular Material** e icone `<mat-icon>`. jQuery e il JavaScript di Bootstrap 3 servono solo allo
  script del menu SSO del CNR (`core/auth/menu-sso-cnr.ts`): ESLint vieta di importarli o usare `$`/`jQuery` altrove.
- **Tipi espliciti.** `any` e `$any()` sono vietati (`@typescript-eslint/no-explicit-any`,
  `@angular-eslint/template/no-any`). Per le risposte del backend usa i tipi di `core/modelli` e `core/proxy/tipi-proxy.ts`;
  per dati davvero sconosciuti `unknown` e un controllo.
- **Traduzioni senza HTML.** I testi in `i18n/it.json` e `i18n/en.json` sono testo semplice: grassetti, link e a capo
  vanno nel template. Usa `{{ 'chiave' | translate }}`, mai `[innerHTML]` con `translate`. `[innerHTML]` è ammesso solo
  nei punti elencati in `e2e/testi-html.spec.ts` (contenuti già ripuliti da Angular). Ogni chiave nuova va in entrambe le lingue.
- **Nomi in italiano** per file, classi, metodi e variabili del dominio (`ordine-missione`, `caricaUo`, `elencoGae`),
  come nel backend. File in kebab-case: `nome.component.ts`, `nome.service.ts`, `nome.spec.ts`.
- **Comportamento invariato.** Stesse chiamate REST, stessi parametri e messaggi del backend: una correzione di
  comportamento va descritta nella pull request e, se visibile, in `MIGRAZIONE-ANGULAR.md`.
- **Accessibilità.** Le pagine nuove vanno aggiunte a `e2e/accessibilita.spec.ts` (axe-core, nessuna violazione grave).

## Test
- Funzioni pure, servizi e classi estratte: test unitari Vitest accanto al file (`*.spec.ts`).
- Pagine e flussi: un test in `e2e/`; se servono nuove risposte del backend, aggiungile a `e2e/mock-backend.ts`
  con la stessa forma di quelle vere.

## Dipendenze e versione
- Versioni esatte in `package.json` (niente `^`), aggiornate con le pull request di Dependabot.
- La versione di `package.json` segue quella del `pom.xml`: `npm run versione` la controlla, `npm run versione:allinea`
  la copia dal `pom.xml` (il workflow di rilascio lo fa da solo).
