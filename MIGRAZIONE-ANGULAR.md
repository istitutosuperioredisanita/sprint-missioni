# Migrazione del frontend da AngularJS ad Angular

## In breve
- Il frontend è un'applicazione **Angular 22** con l'interfaccia di **Bootstrap Italia 2** (design system AgID:
  colori `#0066CC`, carattere Titillium Web). **Angular Material non c'è più**: menu, finestre, notifiche, tooltip,
  campi, select, suggerimenti e date sono marcatura di Bootstrap Italia con il comportamento di Angular CDK
  (overlay, dialog, menu). Vedi [Bootstrap Italia](#bootstrap-italia).
  **AngularJS non c'è più**: niente `angular`, `ngRoute`, `ngStorage`, `angular-translate`, `@angular/upgrade`.
- **Senza zone.js** (change detection *zoneless*, il default di Angular 22): lo stato delle pagine è in signal.
  Vedi [Angular 22 senza zone.js](#angular-22-senza-zonejs).
- **La logica non cambia**: stesse chiamate REST, stessi parametri, controlli, messaggi e navigazione. Cambia la UI.
  Le poche correzioni di comportamenti errati sono elencate più sotto.
- Indirizzi invariati (`#/percorso`, con gli stessi parametri facoltativi), token in un cookie HttpOnly (vedi
  [docs/SICUREZZA.md](docs/SICUREZZA.md): dopo l'aggiornamento serve un nuovo accesso, una volta), stessa sessione in `sessionStorage` (chiavi `ngStorage-*`), stesso cookie della lingua: chi aggiorna non perde la sessione.
- Interfaccia: intestazione dei documenti con chip di stato e percorso, icone delle sezioni, richieste
  aggiuntive a riquadri, barra dei pulsanti fissa, stato come chip negli elenchi, notifiche per gli esiti
  positivi. Vedi [Interfaccia](#interfaccia).
- Interfaccia in **italiano e inglese** (menu "Lingua"); elenchi, export Excel e scelta del dipendente più veloci;
  pagina FAQ con ricerca e categorie.
- 174 test end-to-end Playwright con backend simulato (`e2e/`, compreso il controllo di accessibilità axe-core) e
  205 test unitari Vitest (`app/**/*.spec.ts`, un file per cartella); lint con ESLint + angular-eslint senza errori.
- **Stato: completa e pronta per il merge in `master`**, dopo le prove con il backend vero elencate in
  [Prima del merge](#prima-del-merge-prove-con-il-backend-vero).

## Comandi
```bash
npm ci            # dipendenze da package-lock.json
npm start         # sviluppo su http://localhost:4200, api/ inoltrate a :8080 (proxy.conf.json)
npm run build     # build di produzione in target/www
npm run e2e       # test e2e sulla build (prima npm run build)
npm test          # test unitari (Vitest in jsdom, ng test)
npm run lint      # ESLint con angular-eslint e typescript-eslint (eslint.config.js)
npm run verifica  # tutto in fila: lint, test unitari, tipi degli e2e, build, e2e (si ferma al primo errore)
npm run test:coverage, npm run e2e:backend, npm run schermate, npm run versione   # vedi README.md
```
Maven compila il frontend da solo (`frontend-maven-plugin`, Node scaricato in `./node`) e mette `target/www` nella war,
con i profili `dev` e `prod`. Solo backend: `mvn -DskipFrontend ...`.
Avviando `MissioniApplication` (anche da IntelliJ) dopo un `npm ci && npm run build`, Spring Boot serve `target/www`
(`FrontendDocumentRootConfiguration`): non servono Node né `npm start`.

## Cosa è cambiato nel progetto
| Prima | Dopo |
|---|---|
| Bower, Grunt (`bower.json`, `.bowerrc`, `Gruntfile.js`) | npm + Angular CLI (`package.json`, `angular.json`, `tsconfig*.json`) |
| `scripts/` (~14.000 righe JS), `views/` (45 viste) | `app/` in TypeScript: componenti standalone, signals, OnPush |
| `ngRoute` (`scripts/app.js`) | Angular Router con `withHashLocation()` (`app/app.routes.ts`) |
| `AuthenticationSharedService`, `Session`, `AccessToken`, http-auth-interceptor | `core/auth`, `core/sessione` (stessa logica) |
| `$rootScope` | `StatoAppService` (signals) |
| `$sessionStorage` (ngStorage) | `SessionStorageService`, stesso formato (`ngStorage-<nome>`) |
| angular-translate, tmhDynamicLocale | ngx-translate + `LinguaService` (cookie `NG_TRANSLATE_LANG_KEY`) |
| ui-select, selectize, datepicker Bootstrap, blueimp, ng-currency, moment, lodash | componenti Angular con Bootstrap Italia (`shared/campo`, `shared/ricerca-select`, `shared/intervallo-date-ora`, `shared/allegati-ordine`, …) |
| modali Bootstrap/jQuery del servizio `ui` | `UiService` con finestre `app-finestra` (modale di Bootstrap Italia, `Dialog` di Angular CDK) |
| `styles/bootstrap.css`, `font-awesome.css`, `main.css`, `missioni.css` caricati da `index.html` | `app/styles/`: solo le regole che si applicano davvero alle pagine, in un unico foglio della build |
| icone glyphicon e Font Awesome | icone SVG di Bootstrap Italia (`<app-icona>`, sprite incluso nella build) |
| `i18n/` con 14 lingue (solo `it` attiva in `LANGUAGES`) | `i18n/it.json` e `i18n/en.json` (base per una traduzione) |
| ExcelJS da `vendor/` con un tag script; `markdown` 0.5 globale; swagger-ui 2.2.10 (jQuery 1.8, Handlebars, Backbone) | ExcelJS con `import()` (chunk separato, scaricato al primo export); `marked` nel chunk delle note di rilascio; swagger-ui 5 (`swagger-ui-dist`) |
| `index.html` con commenti condizionali IE e Google Analytics commentato | `index.html` minimo: `<html lang="it">`, icona, `<app-root>` (lo script SSO si carica solo con Keycloak) |
| nessun test unitario né lint (JSHint di Grunt) | Vitest (`ng test`, `tsconfig.spec.json`) ed ESLint (`ng lint`, `eslint.config.js`) |

Stili (`app/styles/`, in quest'ordine in `angular.json`):
- `stili-base.scss`: base dell'applicazione, in quest'ordine:
  - `_font-italia.scss`: Titillium Web, Roboto Mono e Lora dal pacchetto `bootstrap-italia` (woff2 nella build, niente CDN);
  - `_bootstrap-italia.scss`: Bootstrap Italia 2.18 dai sorgenti SCSS, solo le parti usate (base, griglia, utilità di
    layout, intestazione, piede, pulsanti, avvisi, chip, tabelle, paginazione, dropdown e liste di link, modale,
    notification, tooltip, moduli, validazione, autocomplete). Il foglio completo pesa ~600 KB. Lo script di
    Bootstrap Italia non si usa;
  - `_compatibilita.scss`: interlinea di `dt`/`dd`, triangolino dei menu e anello di fuoco solo da tastiera;
  - `_missioni.scss`: le regole rimaste di `main.css`/`missioni.css`.
- `sso-cnr.scss`: glyphicon, tooltip e popover di Bootstrap 3, usati solo dal menu SSO del CNR. Non entra nello
  stile dell'applicazione: la build lo produce come `sso-cnr.css` (`"inject": false`).
- `tema.scss` (al posto del tema Material): variabili `--tema-*` con i colori di Bootstrap Italia (primario
  `#0066CC`, testo `#1a1c20` e `#5d7083`, bordi `#d9dadb`, successo `#008055`, errore `#cc334d`), stili dei pannelli
  sovrapposti di Angular CDK (`cdk.overlay()`), sfondo e pannello delle finestre, elenco dei suggerimenti, controlli
  dei campi (riga inferiore `#5d7083`, blu al fuoco, rossa se non valido).
- `aspetto.scss`: aspetto di corpo, titoli, banner, contenitore della pagina, piede, etichette e dimensioni
  delle icone (in px, come prima).

Icone: tutte `<app-icona nome="…" />`, con lo sprite SVG di Bootstrap Italia (vedi [Bootstrap Italia](#bootstrap-italia)).
Glyphicon, Font Awesome e il font Material Icons non sono più usati e sono stati tolti dalla build (anche i pacchetti
`@angular/material` e `@material-design-icons/font`).

Nessuno script globale all'avvio. jQuery e cinque plugin di Bootstrap 3 (`transition`, `tooltip`, `popover`,
`dropdown`, `collapse`) servono solo allo script SSO del CNR (`create-cnr-sso-menu.js` apre i suoi menu con i
popover). La build li mette in `sso-cnr.js` (107 KB, 34 KB compressi) con `"inject": false`, quindi non sono in
`index.html`. `core/auth/menu-sso-cnr.ts` scarica `sso-cnr.css`, `sso-cnr.js` e lo script di `apps.cnr.it` solo
quando l'accesso avviene con Keycloak, poi `AuthService` crea i pulsanti "app" e "utente". Se lo script del CNR non
si carica, l'accesso prosegue senza i pulsanti e in console resta un avviso (prima un errore bloccava l'accesso
sulla pagina di login). Se il menu SSO reale usasse un altro plugin (es. `modal`) basta aggiungerlo in
`angular.json` ("scripts", bundle `sso-cnr`).

Librerie esterne:
- **ExcelJS** (export degli elenchi): `import('exceljs')` in `core/excel/excel-export.service.ts`. È un chunk della
  build con hash (niente cache vecchie), non precaricato: si scarica solo al primo "Esporta Excel" (~218 KB compressi).
- **marked** 18 (note di rilascio, `features/release-notes`): sostituisce `markdown` 0.5, non più mantenuta.
- **swagger-ui 5** (`swagger-ui/index.html`, menu Admin → API): legge `/v3/api-docs`, pubblicato da
  **springdoc-openapi 2.6** (aggiunto al `pom.xml`, `springdoc.api-docs.path` in `application.yml`; il backend la lascia
  pubblica in `MissioniSecurityConfiguration`). Usa il cookie HttpOnly della sessione e manda
  `X-Requested-With`. Prima il backend non aveva né springdoc né springfox: `/v3` e `/v2/api-docs` davano 404 e la
  pagina mostrava "Failed to load API definition … 404 ../v2/api-docs". Il ripiego su `/v2` (springfox, che non esiste
  per Spring Boot 3) è tolto: se `/v3/api-docs` manca la pagina lo dice in chiaro.

Backend: `FrontendDocumentRootConfiguration.java` (nuovo) e `pom.xml` (build del frontend); per la sicurezza del token
`TokenCookie`, `JWTFilter`, `OAuthCompatibilityResource` (cookie e `POST /api/logout`), `X-Frame-Options: SAMEORIGIN`
(vedi [docs/SICUREZZA.md](docs/SICUREZZA.md)).

## Struttura
```
src/main/webapp/
  index.html                 <app-root>
  app/
    main.ts, app.config.ts   avvio (bootstrapApplication), router, HttpClient, traduzioni
    app.component.ts         shell: salta al contenuto, intestazione, banner (home e login), pagina, piede, barra "Operazione in corso"
    app.routes.ts            rotte: stessi percorsi, ordine e ruoli di ngRoute
    core/auth/               AuthService (login, valid, logout, isAuthorized), token, interceptor 401/403, eventi
    core/sessione/           utente collegato (Session), SessioneAppService (sessione usata dalle pagine), stato globale, sessionStorage
    core/routing/            percorsi alla ngRoute, parametri della rotta, verifica a ogni cambio pagina
    core/http/               errori applicativi in finestra, 401 → login
    core/proxy|date|ui|elenchi|excel|costanti|i18n   servizi comuni, iniettati direttamente dalle pagine
    core/modelli/            tipi dei dati SIPER/SIGLA (AccountUtente, Persona, UnitaOrganizzativa, TipoSpesa, …)
    core/debug/              window.missioni.get('<servizio>') per console e test
    features/                pagine
    shared/                  componenti condivisi (menu, utente-lavoro, elenco, allegati, …)
    styles/                  stili-base (Bootstrap Italia ridotto), tema, aspetto
e2e/                         test Playwright e backend simulato
```

## Pagine
| Rotta | Componente |
|---|---|
| `#/`, `#/login`, `#/logout`, `#/error` | `features/home`, `features/login`, `features/error-page` |
| `#/faq`, `#/manual`, `#/release` | `features/faq`, `features/manual`, `features/release-notes` |
| `#/autoPropria`, `#/datiPatente` | `features/anagrafiche` |
| `#/settings`, `#/password`, `#/register` | `features/account` |
| `#/metrics`, `#/health`, `#/configuration`, `#/logs`, `#/audits` (admin) | `features/amministrazione` |
| `#/config` | `features/config` |
| `#/elenco-ordini-missione`, `#/elenco-rimborsi-missione`, `#/ordini-missione-da-rendere-definitivi` | `features/elenchi` |
| `#/ordine-missione/:idMissione?/:validazione?` | `features/ordine-missione/pagina` |
| `#/ordine-missione/{taxi,autoNoleggio,auto-propria}/:id/:validazione?`, `…/richiesta-anticipo/…` | `features/ordine-missione/mezzi`, `…/anticipo` |
| `#/rimborso-missione/:idMissione?/:validazione?` | `features/rimborso-missione/pagina` |
| `#/…/ordine-missione-dettagli/…`, `#/…/rimborso-missione-dettagli/…` | `features/dettagli-spesa` |
| `#/annullamento-ordine-missione/…`, `#/annullamento-rimborso-missione/…` | `features/annullamenti` |
| qualsiasi altro indirizzo | home |

Rimosse perché senza backend (residui JHipster): `activate`, `sessions`, `helpdesk`, `docs` (il menu Admin apre
`swagger-ui/index.html`).

**Pagine di amministrazione (Metrics, Health, Configuration, Logs, Audits) collegate all'actuator di Spring Boot 3.**
Chiamavano gli URL di Spring Boot 1/JHipster (`metrics/metrics`, `dump`, `health`, `configprops`, `app/rest/logs`,
`app/rest/audits/byDates`), che nel backend attuale non esistono: le pagine restavano vuote. Ora:
- backend (`application.yml` e `application-showcase.yml`): `management.endpoints.web.base-path: /management`
  (al posto di `management.context-path`, chiave di Spring Boot 1 ignorata), esposti `health, info, metrics,
  threaddump, configprops, loggers, auditevents`, dettagli di health solo agli amministratori. In
  `MissioniSecurityConfiguration` `/management/health` e `/info` restano pubblici; il resto di `/management/**` era
  riservato a `ROLE_ADMIN`, ma gli amministratori LDAP (`admin.usernames`) hanno l'autorità `ADMIN#missioni`
  (`Costanti.ROLE_ADMIN`, la stessa di `ConfigResource`): ora sono ammesse entrambe.
  `ActuatorAuditConfiguration` registra gli accessi in memoria (`InMemoryAuditEventRepository`) per la pagina Audits;
  con `management.auditevents.enabled: false` (profilo dev) la registrazione è spenta.
- frontend (`amministrazione.service.ts`): chiama `management/metrics/{nome}` (Micrometer), `management/threaddump`,
  `management/health`, `management/configprops`, `management/loggers` (cambio livello con POST
  `management/loggers/{nome}`) e `management/auditevents?after=…`, e converte le risposte nella struttura di prima
  (funzioni `daMicrometer`, `daHealth`, `daConfigprops`, `daLoggers`, `daAuditEvents`): le pagine restano uguali.
  In Metrics le medie a 1/5/15 minuti e i percentili non esistono in Micrometer: le colonne a 1/5/15 minuti sono tolte,
  i percentili restano vuoti; i tempi per servizio sono per URI REST (`/api/...`, `/app/rest/...`, al massimo 60).
  In Configuration Spring Boot 3 maschera i valori (`******`) per sicurezza.

## Angular 22 senza zone.js
L'applicazione usa `provideZonelessChangeDetection()` (`app/app.config.ts`): niente polyfill `zone.js` in
`angular.json` e niente dipendenza in `package.json`. Bundle iniziale da ~242 a ~230 KB compressi.
- L'interfaccia si aggiorna quando cambia un **signal** letto dal template, quando scatta un evento del template o
  quando un pannello di Angular CDK (menu, finestra, suggerimenti) si apre o si chiude. Lo stato delle pagine è già in signal, quindi non serve altro.
- Le chiamate asincrone (HTTP, promesse del proxy, eventi del servizio di autenticazione) aggiornano i signal
  direttamente: **non esiste più `NgZone.run`**, non va reintrodotto. Una callback che modifica una proprietà non
  signal letta dal template non aggiorna la pagina: la proprietà deve essere un `signal`.
- Gli `effect` e i `computed` sostituiscono le sottoscrizioni che servivano a ricalcolare valori derivati.

## Bootstrap Italia
Lo stile delle pagine segue il design system della PA (Bootstrap Italia 2, AgID/Designers Italia), per tutti i
componenti: Angular Material non si usa più. Lo script di Bootstrap Italia non si usa: aperture, chiusure,
posizionamento e tastiera di menu, finestre, tooltip ed elenchi di suggerimenti sono di Angular CDK (`@angular/cdk`:
`Overlay`, `Dialog`, `CdkMenu`), con la marcatura e le classi di Bootstrap Italia (vedi [Stili](#cosa-è-cambiato-nel-progetto)).
- **Intestazione** (`shared/menu`): markup `it-header-wrapper` in tre fasce.
  - Fascia slim: "Istituto Superiore di Sanità" (link a www.iss.it, da 768px in su), menu Lingua, pulsanti del menu SSO
    del CNR sotto 992px (`.sso-cnr-menu`) e "Disconnetti" (`menu-esci`, solo con l'accesso locale).
  - Fascia centrale: logo ISS, titolo e sottotitolo (`global.sottotitolo`). Il logo (`images/logoISS.png`, anche icona
    della scheda e piede) è a 192px, nitido sugli schermi ad alta densità; è ricavato dal logo del banner
    `images/missioniISS.png`, nel blu del logo di prima (`#23408f`).
  - Barra di navigazione: Home, Manuali, FAQ e i menu Anagrafiche, Gestione e Amministrazione. La voce della pagina
    corrente ha `aria-current="page"`. I menu a tendina sono le dropdown di Bootstrap Italia
    (`.dropdown-menu` con `.link-list`) aperte da `CdkMenu` di Angular CDK (frecce, Esc, ruoli `menu`/`menuitem`).
  - Sotto 992px (breakpoint `lg`) la barra è il pannello laterale di Bootstrap Italia: si apre con il pulsante a tre
    righe (`menu-apri`) e si chiude scegliendo una voce, con Esc, con il pulsante di chiusura o toccando lo sfondo.
    I pannelli sovrapposti (menu, finestre, tooltip) sono sopra il pannello laterale (`.cdk-overlay-container`,
    z-index 1060).
  - Il menu SSO del CNR aggiunge i suoi pulsanti a `#navbar-collapse > ul` (la lista della barra) da 992px in su,
    altrimenti a `.sso-cnr-menu` (prima la soglia era 768px, quella della vecchia barra).
- **Piede**: `it-footer` con logo, titolo e la riga del copyright. Resta sempre in fondo alla finestra anche nelle
  pagine con poco contenuto (manuali, dati patente, impostazioni): `app-root` è una colonna flessibile alta almeno
  quanto la finestra (`min-height: 100dvh`) e il corpo della pagina (`.pagina__corpo`) occupa lo spazio libero. Nelle
  pagine più lunghe della finestra il piede segue il contenuto.
- **Salta al contenuto**: nel contenitore `skiplinks` di Bootstrap Italia; resta un pulsante, perché con gli indirizzi
  `#/percorso` un link a `#contenuto` cambierebbe pagina.
- **Indicatore di fuoco**: l'anello bianco e nero di Bootstrap Italia su collegamenti e pulsanti, solo da tastiera
  (`:focus-visible`, `_compatibilita.scss`). Il file `utilities/focus` di Bootstrap Italia non si importa: mette
  l'anello su ogni `:focus`, anche dopo un clic, e lo toglie per il mouse solo con il suo script.
- **Icone**: `app-icona` (`shared/icona`) mostra le icone dello sprite SVG di Bootstrap Italia
  (`bootstrap-italia/svg/sprites.svg`, copiato dalla build). Accetta i nomi `it-*` di Bootstrap Italia o i nomi
  Material usati finora, convertiti con la tabella `ICONE_BOOTSTRAP_ITALIA` (un nome che non è nella tabella mostra
  `it-info-circle`). L'icona è decorativa (`aria-hidden`): il testo o l'`aria-label` stanno sul pulsante.
  `<mat-icon>`, `MatIconModule`, `MatIconRegistry` e il font Material Icons non si usano più.
- **Pulsanti**: classi `btn` di Bootstrap Italia al posto dei pulsanti Material (`MatButtonModule` non si usa più).
  | Prima | Ora |
  |---|---|
  | `mat-flat-button` | `btn btn-primary btn-xs` |
  | `mat-stroked-button` | `btn btn-outline-primary btn-xs` |
  | `mat-button` | `btn btn-link btn-xs` |
  | `mat-icon-button` | `btn btn-icona` (rotondo 40px, 32px dentro i campi; `aspetto.scss`) |
  | pulsante "Elimina" | `btn btn-danger btn-xs` (`btn-outline-danger` per le azioni secondarie) |

  Un'icona dentro un `.btn` è a 20px (18px con `btn-xs`), separata dal testo da 6px.
- **Caricamento** (`shared/caricamento`), al posto di `mat-progress-bar` e `mat-spinner`:
  - `app-barra-avanzamento`: barra `.progress` di Bootstrap Italia; senza `valore` è indeterminata
    (`.progress-indeterminate`), con `[valore]="0-100"` mostra la percentuale (`role="progressbar"`, `aria-valuenow`).
    L'attributo `data-modo` vale `determinate` o `indeterminate`.
  - `app-caricamento`: spinner `.progress-spinner` di Bootstrap Italia, 32px (`sm`, predefinito) o 18px
    (`dimensione="xs"`, accanto ai campi); `role="status"` con il testo `global.caricamento` per i lettori di schermo.
- **Icone dell'applicazione** (`images/icone-missioni.svg`, nomi `mi-...` in `app-icona`): per i concetti che il set di
  Bootstrap Italia non ha, nello stesso stile (24x24, tratto sottile): `mi-patente` (tessera con foto: Dati Patente nel
  menu Anagrafiche e nella scheda dell'autorizzazione all'auto propria, nome logico `badge`), `mi-auto` (Auto Propria,
  nome logico `directions_car`) e `mi-percorso` (due punti uniti da un tragitto: titolo della sezione Spostamenti).
- **Caselle di spunta** (`app-spunta`, `shared/spunta`): `.form-check` di Bootstrap Italia al posto di `mat-checkbox`, con
  la stessa interfaccia: `[checked]`, `[disabled]` (anche l'attributo `disabled`), `[formField]` dei signal forms
  (`FormCheckboxControl`). L'evento si chiama `(cambio)` invece di `(change)` e ha la stessa forma: `$event.checked`.
  Il testo è l'etichetta (`<label for>`); l'input nativo, trasparente, sta sopra la casella disegnata da Bootstrap
  Italia (28px) e riceve clic e tocchi. `data-testid` resta sull'elemento, l'input è al suo interno.
- **FAQ**: le domande sono un accordion di Bootstrap Italia (`.accordion-button` con `aria-expanded` e `aria-controls`,
  risposta in `.accordion-collapse`), aperto e chiuso in Angular (`aperta()`, `alterna()`, "Apri/Chiudi tutte"); con
  una ricerca o una categoria che trova al massimo 3 domande le risposte sono già aperte. I filtri per categoria sono
  chip di Bootstrap Italia usati come pulsanti a due stati (`aria-pressed`), con la classe condivisa `.chip-filtro`
  (`aspetto.scss`), usata anche dal filtro dei thread nella pagina Metrics.
- **Livelli dei log** (pagina Logs): gruppo di pulsanti di Bootstrap Italia con radio nativi (`.btn-group`,
  `input.btn-check` + `label.btn`) al posto di `mat-button-toggle-group`: ruolo radio e frecce da tastiera del browser,
  un colore per livello. `mat-chip` e `mat-button-toggle` non si usano più.
- **Finestre di dialogo** (messaggi, impegno, cronologia): `app-finestra` (`core/ui/finestra.component.ts`), la modale
  di Bootstrap Italia (`.modal-dialog`, `.modal-content`, `.modal-header`, `.modal-body`, `.modal-footer`) aperta con
  il `Dialog` di Angular CDK al posto di `MatDialog`: sfondo scuro, fuoco nella finestra e restituito alla chiusura, Esc,
  `role="dialog"` con `aria-labelledby` sul titolo. Le opzioni comuni sono in `DEFAULT_DIALOG_CONFIG` (`app.config.ts`).
  Nei test e2e la finestra è `cdk-dialog-container`. La X di chiusura è `btn btn-icona`, "Annulla" e "Chiudi" sono
  `btn btn-outline-primary btn-xs`.
- **Tabelle**: tutte `<table class="table">` di Bootstrap Italia (`MatTableModule`, `MatPaginator` e `MatSort` non si
  usano più). Intestazione semibold 14px con bordo inferiore di 2px (`aspetto.scss`), riga al passaggio del mouse in
  azzurro chiaro (`#f2f7fc`). Negli elenchi (`app-tabella-missioni`) l'ordinamento è un pulsante nell'intestazione
  (`aria-sort`, crescente → decrescente → ordine del server) e la paginazione è la `.pagination` di Bootstrap Italia
  (prima, precedente, fino a 5 numeri di pagina, successiva, ultima) con la `.form-select` delle righe per pagina e
  l'intervallo "1 – 10 di 25". Si disegnano solo le righe della pagina; righe per pagina e pagina da ripristinare come
  prima. Home, manuali, auto propria, cronologia, spostamenti e pagine di amministrazione usano la stessa `.table`.
- **Colori**: solo quelli di Bootstrap Italia (primario `#0066CC`, successo `#008055`, avviso `#995C00`, pericolo
  `#CC334D`, testo `#1a1c20` e `#5d7083`, bordi `#d9dadb`). I riquadri della home per tipo di documento usano primario
  (ordini), successo (rimborsi), pericolo (annullamento ordini) e avviso (annullamento rimborsi); i livelli dei log e gli
  stati delle pagine di amministrazione le tinte chiare degli stessi colori. Le icone d'azione colorate usano le classi
  `icona--successo`, `icona--avviso` e `icona--pericolo` (`aspetto.scss`) al posto degli stili inline.
- **Menu a tendina** (barra di navigazione): dropdown di Bootstrap Italia (`.dropdown-menu.menu__pannello`,
  `.link-list`, voci `.dropdown-item.list-item` blu, sottolineate al passaggio del mouse) con `CdkMenu`.
- **Notifica di esito** (`app-notifica`, `NotificheService`): la notification "success" di Bootstrap Italia
  (`.notification.with-icon.success.dismissable`): riquadro bianco con bordo sinistro e icona verdi (`#008055`), "Chiudi".
  Sta in un contenitore `aria-live` sempre presente, così i lettori di schermo annunciano il testo.
- **Tooltip** (`[appTooltip]`, `shared/tooltip`, al posto di `matTooltip`): il tooltip di Bootstrap Italia (`.tooltip`,
  `.tooltip-inner`) in un pannello di Angular CDK, sopra l'elemento o sotto se manca spazio; compare al passaggio del
  mouse e al fuoco da tastiera (ritardo con `appTooltipRitardo`), sparisce con Esc; testo collegato con `aria-describedby`.
- **Caselle di spunta** (`app-spunta`): bordo `#5d7083` se non scelte, blu pieno con spunta bianca se scelte. In sola
  lettura la voce scelta resta piena in grigio scuro (`#5d7083`), le altre hanno bordo e testo attenuati.
- **Peso del CSS** (`_bootstrap-italia.scss`): esclusi i moduli non usati (card, varianti di colore delle tabelle, briciole di pane, elenchi di
  link, badge), la griglia completa (restano `.row` e `.col-12`), le varianti dei pulsanti per colori diversi da primario
  e pericolo e le classi di utilita' diverse da `d-*`. Il foglio `styles` passa da 289 a 168 KB (da 31 a 24 KB
  compresso), senza differenze nelle schermate. Per usare una classe esclusa va aggiunta lì (commenti nel file).
- **Colori delle sezioni**: la striscia del titolo (`--sezione`) ha un colore per tipo di sezione, definito una sola
  volta in `styles/_icone-sezioni.scss` insieme all'icona, uguale in tutte le pagine. Nei componenti i colori di riserva
  di `var(--tema-*, ...)` sono quelli di Bootstrap Italia impostati in `tema.scss`.
- **Colori di sistema** (`tema.scss`): le variabili `--tema-*` (prima `--mat-sys-*`) usate dai riquadri delle pagine
  hanno i valori dei token di Bootstrap Italia 2.18 (testo `#1a1c20`, testo attenuato `#5d7083`, bordi `#d9dadb`, fondi
  azzurri `#f3f7fc` e neutri `#f5f5f5`, verde `#008055` per gli esiti, rosso `#cc334d` per gli errori). La nota dei
  mezzi di trasporto usa l'arancio dei warning (`#fff4e5` / `#663d00`). La pagina di errore usa una card di Bootstrap
  Italia (`.card.card-bg`): `MatCardModule` non si usa più.
- **Titoli delle pagine** (ordine, rimborso, elenchi, mezzi, dettagli spese, annullamenti, account, amministrazione,
  configurazione): Titillium in grassetto (700), 24px su 32px, colore `#1a1c20`, come i titoli di Bootstrap Italia.
  I testi dei titoli (`*.title` in `i18n/it.json` ed `en.json`) hanno solo l'iniziale maiuscola ("Ordine di missione",
  "Richiesta taxi per ordine di missione numero ..."), non più tutto in maiuscolo.
- **Sezioni e riquadri**: card di Bootstrap Italia (`styles/componenti.scss`): bianche, angoli 4px, bordo
  `#d9dadb`; titolo 18px semibold su fondo bianco, icona blu e una striscia di 4px a sinistra del colore della sezione.
  Contenitore della pagina (`.well`), banner e gli altri riquadri (intestazione del documento, tabelle, schede dei mezzi
  e delle spese, messaggi della home) hanno gli angoli di 4px; il contenitore ha l'ombra leggera delle card.
- **Campi** (`shared/campo`, `CAMPI` da importare nei componenti), al posto di `mat-form-field`, `matInput`,
  `mat-select`, `mat-autocomplete` e `mat-datepicker`:
  | Prima | Ora |
  |---|---|
  | `<mat-form-field>` + `<mat-label>` | `<app-campo [etichetta]="…">` (`.form-group` con l'etichetta sempre sopra il campo) |
  | `<input matInput>`, `<textarea matInput>` | `<input appCampo>`, `<textarea appCampo>` (`.form-control`) |
  | `<mat-error>` / `<mat-hint>` | `<span campoErrore>` / `<span campoAiuto>` |
  | `matIconPrefix` / `matIconSuffix` | `campoPrima` / `campoDopo` (icone, pulsanti "svuota", "€") |
  | `<mat-select>` + `<mat-option>` | `<select appCampo [appScelta]="valore" (sceltaChange)="…">` + `<option [appOpzione]="v">` (select nativa `.form-select`; valori di qualsiasi tipo; con `[formField]` su testi basta `[value]`) |
  | `mat-autocomplete` | `<input appCampo [appSuggerimentiPer]="elenco">` + `<app-suggerimenti #elenco>` con `<li [appSuggerimento]="v">`: elenco `.autocomplete-list` di Bootstrap Italia, ruoli combobox/listbox/option, frecce, Invio, Esc |
  | `matDatepicker`, `mat-date-range-input` | `<app-data>`: `input type="date"` nativo con il calendario del browser; valore `Date` (mezzanotte locale) o `null`, `[formField]` o `[(value)]`, `min`/`max` |

  Con `[campo]="modulo.x"` i messaggi `campoErrore` entrano nella pagina solo quando il campo non è valido ed è stato
  toccato (come `mat-error`), con la riga rossa (`.is-invalid`), `aria-invalid` e `aria-describedby` sugli errori;
  senza, si mostrano quando ci sono. Aspetto (`tema.scss`): riga inferiore `#5d7083`, blu `#0066cc` di 2px al fuoco,
  rossa `#cc334d` se non valido; nei campi disabilitati fondo grigio chiaro e testo `#5d7083`. Gli avvisi della
  ricerca del dipendente ("nessun dipendente trovato", "altri dipendenti") e della tipologia di spesa ("nessun
  risultato") sono testi di aiuto sotto il campo, non voci dell'elenco.

## Interfaccia
Componenti dell'interfaccia al posto del markup semplice delle pagine. Cambia solo la presentazione: stesse regole,
stessi campi, stessi pulsanti e stessi `data-testid`.
- **Stampa dell'ordine e del rimborso** (Ctrl+P sulla pagina): A4 verticale (`@page documento` in `aspetto.scss`),
  una sola colonna con i dati del documento; non si stampano indice delle sezioni, barra dei pulsanti, ricerca del
  dipendente, duplicazione, cronologia e pulsanti (restano le richieste aggiuntive, che dicono Si/No). I campi si
  stampano come valori (niente fondo grigio, frecce delle select, icone del calendario, testi segnaposto) e le note
  intere. Gli allegati compaiono se la sezione e' gia' stata vista sullo schermo (si caricano solo allora). La stampa
  ufficiale resta il PDF del server.
- **Scorciatoie da tastiera** (`ScorciatoieService`, `core/ui`, creato all'avvio): **Ctrl+S** (Cmd+S su Mac) preme il
  pulsante di salvataggio della pagina (`data-scorciatoia="salva"`: ordine, rimborso, mezzi di trasporto, anticipo,
  annullamenti), anche mentre si scrive in un campo; nelle altre pagine non fa nulla (niente "Salva con nome" del
  browser). **/** porta il fuoco sul campo di ricerca (`data-scorciatoia="cerca"`: anno negli elenchi, ricerca nelle
  FAQ), se non si sta gia' scrivendo in un campo. Con una finestra di dialogo aperta non agiscono sulla pagina sotto.
  I pulsanti e i campi hanno `aria-keyshortcuts`; il suggerimento di "Salva in bozza" dice "(Ctrl+S)".
- **Solo computer**: l'applicazione non gestisce telefono e tablet. Il `viewport` di `index.html` e' fisso a 1280px,
  quindi su telefono e tablet la pagina si apre come su uno schermo largo (da ingrandire con le dita). Non ci sono stili
  per schermi stretti: niente vista a schede negli elenchi (e niente "Ordina per", che serviva solo li'), niente
  pulsanti a tutta larghezza, campi in colonna o nastro "Development" nascosto; l'indice delle sezioni e' sempre la
  colonna a sinistra e la barra dei pulsanti e' sempre fissa in fondo. Il menu SSO del CNR va sempre nella barra di
  navigazione (prima, con `screen.width < 992`, andava nella fascia slim). Resta solo il comportamento di Bootstrap
  Italia sotto i 992px di finestra: la barra di navigazione diventa il pannello laterale aperto dal pulsante a tre
  righe, cosi' in una finestra ridotta del computer il menu non sparisce.
- **Intestazione del documento** (`app-intestazione-documento`, ordine, rimborso e annullamenti di ordini e rimborsi): numero e data con icona, stato e
  stato del flusso di firma come chip colorati (grigio inserito o non inviato, blu confermato, giallo in firma, verde approvato, rosso respinto o
  annullato) e, sotto, il percorso del documento: Inserito → Confermato → Alla firma → Approvato (respinto e annullato
  sono segnalati). I dati SIGLA del rimborso si aggiungono come contenuto con la classe `voce`.
- **Stato dei documenti da lavorare nella home**: dipende dal riquadro, non dal testo del server, ed è uguale per
  ordini, rimborsi e annullamenti: *da confermare* = Non inviato (grigio, orologio), *da inviare alla firma* =
  Confermato (blu, `fact_check`, come lo stato "Confermato" del documento), *da approvare* = Inviato (giallo, `forward_to_inbox`). Gli altri riquadri (respinti,
  approvati, annullati, da rendere definitivi) mostrano lo stato del flusso arrivato dal server (`STATI_LAVORO` in
  `stato-documento.ts`, colonna `statoLavoro` di `home-sezioni.ts`).
- **Chip di stato** (`app-stato-chip`): chip di Bootstrap Italia (`.chip`) in sola lettura, senza hover, con icona e colore. Colore e icona sono nelle
  funzioni di `shared/stato-documento/stato-documento.ts` (codici di `Costanti.java`: INS, INR, CON, DEF, ANN, flusso
  INV, FPF, APP, RUO, RUS). Negli elenchi (colonna `tipo: 'stato'` di `app-tabella-missioni`) e nei riquadri della home
  lo stato è un chip.
- **Titoli delle sezioni** con un'icona di Bootstrap Italia per tipo (anagrafica, ricerca, dati, spese, mandato,
  autorizzazioni, allegati, spostamenti, annullamento). Solo CSS (`styles/componenti.scss`, pseudo-elemento
  `::before` con `mask` e la variabile `--sezione-icona`, definita in `styles/_icone-sezioni.scss` con le icone dello
  sprite): i template non cambiano e le icone non sono lette dai lettori di schermo.
- **Richieste aggiuntive dell'ordine** (anticipo, auto propria, taxi, noleggio): riquadri con icona del mezzo e segno
  Sì/No, evidenziati quando la richiesta è attiva (`richiesta--attiva`). Le regole di disabilitazione sono le stesse.
- **Avvisi** (motivo del rifiuto, stato del pagamento): alert di Bootstrap Italia, `alert-danger` per il rifiuto e
  `alert-info` per il pagamento (l'icona la disegna Bootstrap Italia).
- **Barra dei pulsanti fissa** in fondo alla finestra (ordine, rimborso, mezzi di trasporto): mixin
  `fissa-in-basso` di `styles/_barra-azioni.scss`.
- **Notifiche per gli esiti positivi**: `UiService.ok()` e `ok_message()` mostrano la notification di Bootstrap Italia
  (`NotificaComponent` e `NotificheService`: icona, testo, "Chiudi", chiusura da sola dopo 6 secondi). Non blocca la pagina e resta anche se
  la pagina cambia. Errori, avvisi e conferme restano finestre di dialogo. Nei test e2e l'esito positivo si controlla
  con `chiudiNotifica` (`e2e/mock-backend.ts`).

- **Modifiche non salvate** (tutte le pagine che modificano dati: ordine, rimborso, annullamenti, dettagli di spesa,
  mezzi di trasporto, anticipo, auto propria, patente, impostazioni e password): la direttiva `appTracciaModifiche`
  (`shared/form/traccia-modifiche.directive.ts`) sulla radice della pagina passa a `ModificheService`
  (`core/routing/modifiche-non-salvate.ts`) i campi toccati dall'utente: il valore di un campo si ricorda quando
  riceve il fuoco (`focusin`) e a ogni `input`/`change` si confronta con quello di partenza. **Conta solo un valore
  davvero diverso**: testo scritto e poi cancellato, spunta messa e tolta, la stessa voce scelta di nuovo, una modifica
  annullata con "Annulla" (i valori tornano quelli salvati; la guardia ricalcola con `controlla()`) non chiedono
  conferma. Valgono anche dipendente e mandato; `app-ricerca-select` genera un `change` quando si sceglie una voce.
  File scelti e allegati caricati o eliminati (`app-allegati-ordine`, allegati dell'annullamento del rimborso) contano
  sempre (`segna()`). Caricamenti e ricerche a cascata non contano. **La domanda compare solo con il pulsante
  "Chiudi" della pagina**: `tornaIndietro()` e `StatoElencoService.chiudiDocumento()` chiamano `richiediChiusura()` e
  la guardia `confermaUscita` (su tutte le rotte di `rotta()`) chiede "Esci senza salvare" / "Resta sulla pagina" solo
  per quella navigazione. Menu, link, pulsanti che aprono mezzi, anticipo o dettagli di spesa, tasto indietro del
  browser e chiusura della scheda escono senza domande. Se non c'e' una pagina precedente dell'applicazione (documento
  aperto da un indirizzo diretto, o subito dopo il login: Navigation API, `navigation.entries()`) "Chiudi" va alla home,
  chiedendo conferma prima di cambiare indirizzo (`chiudiVersoHome()`). Lo stato si azzera solo quando un salvataggio, un invio o un'eliminazione riescono
  (`ModificheService.salvate()` nelle pagine; per l'ordine anche il salvataggio del mandato).
  Con "Chiudi" (history.back) il browser e' gia' sulla voce precedente quando
  compare la domanda: con "Resta sulla pagina" la guardia rimette la voce precedente com'era e torna avanti, cosi' un
  "Chiudi" successivo non salta una pagina (per esempio fino al login). Per riconoscere il ritorno indietro
  `ModificheService` numera le voci della cronologia (`history.state.posizioneMissioni`).
- **Preferenze ricordate**: `PreferenzeService` (`core/preferenze`) salva in `localStorage` (chiave
  `missioni.preferenze`) le righe per pagina (tutte le tabelle; prima solo nella sessione del browser, che resta letta
  come valore di partenza) e l'ordinamento di ciascun elenco (`nomePreferenze` della tabella: `elenco-ordini`,
  `elenco-rimborsi`, `ordini-da-rendere-definitivi`). Restano chiudendo il browser e valgono per tutte le schede.
- **Caricamenti**: `app-scheletro` (`shared/scheletro`) mostra la forma del contenuto in arrivo al posto dello spinner:
  tabella negli elenchi durante la ricerca (`inRicerca` in `elenco-base.ts`), riquadri della home durante le quattro
  ricerche, sezioni di ordine e rimborso mentre si apre un documento esistente. Annunciato come "Caricamento in corso".
- **Pulsante in corso**: `PulsanteInCorsoService` (`core/ui/pulsante-in-corso.service.ts`, avviato in
  `app.component.ts`) ricorda l'ultimo pulsante `.btn` premuto; se l'operazione globale (`salvataggio`) parte entro 1,5
  secondi e il pulsante e' ancora nella pagina, gli mette la classe `in-corso` (rotella al posto dell'icona, niente
  doppi clic, stile in `styles/_missioni.scss`) e `aria-busy`. Il riquadro "Operazione in corso" resta solo per i
  lettori di schermo; senza un pulsante (es. conferma da una finestra gia' chiusa) si vede come prima.
- **Allegati di ordine e rimborso** in `@defer (on viewport)`: l'elenco si chiede al server solo quando la sezione
  arriva sullo schermo (prima c'e' uno scheletro). Le pagine sono gia' file separati scaricati in background e la
  cronologia si carica solo al clic, quindi altri `@defer` non darebbero vantaggi misurabili.
- **Indice delle sezioni** (ordine e rimborso): `app-indice-sezioni` (`shared/indice-sezioni`) elenca le sezioni della
  pagina (dati, informazioni finanziarie, mandato, autorizzazioni aggiuntive, allegati). Sta in una colonna a sinistra
  e resta visibile scorrendo.
  Ogni voce mostra la spunta se i campi obbligatori della sezione sono completi, altrimenti quanti ne mancano (in rosso
  dopo un tentativo di salvataggio): il conteggio viene da `campiObbligatori()` con la mappa campo -> sezione
  `SEZIONI_ORDINE` / `SEZIONI_RIMBORSO`. Il conteggio vale in ogni stato del documento: la spunta verde compare appena i
  campi obbligatori della sezione sono compilati (`campiObbligatori(true)`, che guarda anche i campi bloccati); in un
  documento non modificabile con campi ancora vuoti non c'e' conteggio (non si possono piu' correggere) ma il punto
  grigio (`mancantiVoce`). Le sezioni senza campi obbligatori (mandato, autorizzazioni aggiuntive, allegati) hanno la
  spunta verde solo con il documento firmato: stato DEF, e ANN, ANA, ANC perche' l'annullamento parte sempre da un
  documento definitivo (input `completo`); prima restano con il punto grigio. La sezione visibile e' evidenziata (IntersectionObserver); il clic porta alla
  sezione e sposta il focus sul suo titolo. Le sezioni hanno `id="sezione-..."`. Il percorso del documento e il
  riquadro con il motivo del respingimento c'erano gia' (intestazione del documento, `motivazione-flusso`).
- **Stato del salvataggio** (ordine e rimborso): nella barra dei pulsanti `app-stato-salvataggio`
  (`shared/stato-salvataggio`) mostra "Modifiche non salvate" mentre l'utente cambia i dati e "Salvato alle hh:mm" dopo
  un salvataggio riuscito (`ModificheService.segnaSalvataggio("ordine-<id>")`, in memoria per la sessione: resta anche
  quando, dopo il primo salvataggio, la pagina si ricrea su #/ordine-missione/<id>). Il server non manda la data
  dell'ultima modifica (`lastModifiedDate` e' `@JsonIgnore`), quindi l'ora e' quella del browser.
- **Stato vuoto degli elenchi** (`app-stato-vuoto`, `shared/stato-vuoto`): negli elenchi ordini, rimborsi e ordini da
  rendere definitivi, invece del solo testo, icona, titolo "Nessun risultato", un suggerimento e le azioni "Togli i
  filtri e cerca di nuovo" (solo con filtri attivi, `cercaSenzaFiltri()` in `elenco-base.ts`) e "Nuovo ordine/rimborso".
  Usato anche negli annullamenti quando non ci sono documenti annullabili.
- **Importi in euro**: un solo formato per tutte le pagine, `formattaEuro()` in `core/formato/formato.ts`
  ("1.234,50 €", con il punto delle migliaia anche sotto 10.000). L'etichetta dei pasti diventa
  "CENA - Limite di spesa: 44,26 €".
- **Riepilogo degli errori** (ordine e rimborso, `app-riepilogo-errori`): al salvataggio (e a conferma e invio) i campi
  obbligatori che l'utente può valorizzare (gli stessi di `controlloDatiObbligatoriDaGUI` dei servizi Java) sono
  controllati tutti insieme. Se ne manca qualcuno la chiamata non parte: sopra il modulo compare l'elenco dei campi da
  sistemare, che riceve il focus; ogni voce porta al campo, segnato in rosso con il messaggio sotto (`[errore]` di
  `app-campo`, `app-ricerca-select` e `app-intervallo-date-ora`). Le voci spariscono man mano che i campi si sistemano.
- **Filtri degli elenchi** (ordini e rimborsi): sempre visibili anno e stati; gli altri filtri sono nella parte
  "Filtri avanzati", chiusa all'apertura e aperta da sola tornando con "Chiudi" se contiene un filtro usato. Accanto
  all'interruttore il numero dei filtri avanzati valorizzati. Sopra i risultati (anche "da rendere definitivi") i
  filtri dell'ultima ricerca sono chip (`app-filtri-attivi`, `descrizioneFiltri` delle pagine in `ElencoBase`): la X
  toglie il filtro e rifà la ricerca.

**Cambio di comportamento da approvare:** il salvataggio con campi obbligatori vuoti non arriva più al server (che
segnalava un campo alla volta) e i dati dei test e2e dell'ordine in bozza hanno ora importo presunto e luogo di partenza.

**Cambio di comportamento da approvare:** i messaggi di successo ("salvato in bozza con successo", ecc.) non aprono più
una finestra da chiudere.

**Cambio di comportamento da approvare:** le date si scelgono con il campo data del browser (`input type="date"`),
non più con il calendario di Material. Il campo mostra la data nel formato della lingua del browser (gg/mm/aaaa in
italiano) e si compila giorno, mese e anno con la tastiera o con il calendario del browser; non si scrive più il testo
libero (`5.3.26`, `05-03-2026`). I valori inviati al server non cambiano.

### Movimento, anteprima, caricamenti (Angular 22)
- **Transizioni tra le pagine** con le View Transitions del router (`withViewTransitions`): la pagina nuova entra con
  una dissolvenza breve, menu e piè di pagina restano fermi. Saltate con il movimento ridotto del sistema e quando una
  navigazione parte mentre la precedente è ancora in transizione (`app.config.ts`).
- **Comparsa e scomparsa animate** con `animate.enter` / `animate.leave` (senza `@angular/animations`): chip dei filtri,
  riepilogo degli errori, notifiche, righe dei dettagli di spesa e degli spostamenti, allegati, finestre di dialogo,
  apertura dei filtri avanzati. Durate e curve in `styles/movimento.scss`; tutto spento con `prefers-reduced-motion`.
- **Posizione ricordata negli elenchi**: tornando con "Chiudi" l'elenco torna alla stessa altezza e la riga del
  documento appena aperto resta evidenziata; le altre pagine partono dall'inizio (`withInMemoryScrolling`).
- **Menu "⋯" per riga** (CDK Menu) negli elenchi: Anteprima, Apri, Stampa. **Anteprima laterale** (CDK Dialog a destra):
  stato, percorso, dati principali e allegati del documento senza lasciare l'elenco; la barra spaziatrice su una riga
  apre l'anteprima.
- **`httpResource`** per FAQ, note di rilascio, manuali e allegati: scheletro durante il caricamento e, in caso di errore,
  un messaggio dentro il riquadro con "Riprova" (`app-errore-caricamento`) invece della sola finestra di errore.
- **Allegati trascinabili**: zona di rilascio evidenziata, più file insieme, barra di avanzamento per file.
- **`NgOptimizedImage`** per banner e loghi (dimensioni dichiarate, il banner arriva per primo).
- **Date relative nella cronologia** ("3 giorni fa", data completa nel suggerimento) con `Intl.RelativeTimeFormat`.
- **Select con ricerca**: il testo cercato è evidenziato nelle voci, "Nessun risultato per …" quando non trova nulla.
  Non è stata riscritta con `@angular/aria`: il pacchetto è ancora in anteprima per sviluppatori e la select attuale
  segue già lo schema combobox/listbox ARIA.
- **Parametri della pagina** (`ParametriRottaService`): letti dalla rotta attiva del router e non più salvati nel
  controllo di accesso; con più cambi di indirizzo ravvicinati il documento poteva aprirsi come "nuovo".

### Componenti di Bootstrap Italia nella struttura della pagina
- **Briciole di pane** (`app-briciole`, componente "Breadcrumb"): sotto l'intestazione su ogni pagina tranne home, login
  ed errori. Home / elenco / documento / pagina: un documento sta sotto il suo elenco, mezzi, anticipo e dettagli di spesa
  sotto elenco e documento (`shared/briciole/briciole.ts`). L'ultima voce e' il titolo mostrato dalla pagina
  (`TitoloPaginaService.pagina`), con `aria-current="page"`.
- **Piede completo** ("Footer"): marchio, colonne "Missioni" (nuovo ordine, nuovo rimborso, elenchi) e "Supporto"
  (manuali, FAQ, note di rilascio) per l'utente collegato, note legali.
- **Torna su** (`app-torna-su`, "Back to top"): compare dopo 400 px di scorrimento, riporta all'inizio e mette il
  fuoco sul contenuto; sopra la barra dei pulsanti nelle pagine che ce l'hanno.
- **Callout** (`app-callout`): messaggio dell'amministratore in home ("Avviso") e motivo del respingimento di ordine,
  rimborso e annullamenti ("Documento respinto").
- **Badge**: numero dei filtri avanzati compilati negli elenchi.
- Fogli di stile aggiunti a `_bootstrap-italia.scss`: breadcrumb, badge, callout, back-to-top (circa 1,7 KB compressi).

### Meno file: template, stili, test
- **Stili dei componenti condivisi** (`shared/`, `core/ui/`): un solo foglio globale, `styles/componenti.scss`, con un
  blocco per componente. Il selettore di ogni blocco, `:is(app-nome, [data-componente])`, pesa quanto l'attributo che
  Angular aggiunge agli stili di componente, quindi le regole vincono su Bootstrap Italia negli stessi casi di prima.
  Le card delle sezioni (prima `shared/elenco/sezione.scss`, copiato in 23 componenti) stanno qui una volta sola.
  Restano in un foglio del componente solo gli stili grandi (tabella degli elenchi, menu, intestazione del documento,
  indice delle sezioni, scheletro, allegati) e quelli delle pagine (`features/`).
- **Stili delle pagine**: mai nel `.ts`. I componenti piccoli della stessa cartella condividono un foglio
  (`ordine-missione/pagina/riquadri-ordine.scss`; configurazione, log e metriche in `amministrazione.scss`, l'anticipo in
  `mezzo-ordine.scss`); in un foglio condiviso `:host` si scrive `:host(app-nome)`. Un componente che ha solo
  `display: block` usa `host: { class: 'd-block' }`.
- **Template**: nel `.ts` fino a 20 righe (come suggerisce la guida di Angular), altrimenti in un `.html`.
- **Funzioni piccole accorpate**: `shared/form/campi.ts` (primoErrore, numeroDa), `core/formato/formato.ts` (importi,
  evidenziazione), `core/date/date.ts` (data del server, tempo relativo), `core/auth/interceptors.ts` (intestazione
  X-Requested-With e gestione di 401/403); l'interfaccia `Faq` sta nel componente delle FAQ.
- **Test unitari**: un file `.spec.ts` per cartella (28 invece di 45), stessi 189 test.
- Il confronto delle schermate prima/dopo (`npm run schermate`, 34 pagine e stati, compresi amministrazione, mezzi e
  anticipo) non mostra differenze; il peso totale di JavaScript e CSS cala di 14 KB (6 KB compressi), quello iniziale
  sale di 1,5 KB compressi perche' gli stili condivisi arrivano con il foglio globale invece che con le pagine.

### Autorizzazioni aggiuntive: allegati e spostamenti
Nei mezzi di trasporto e nella richiesta di anticipo spostamenti e allegati si salvano subito sul server: aggiungerli
o eliminarli non conta come modifica e "Chiudi" esce senza "Esci senza salvare". La parte e' segnata con
l'attributo `data-salvato-subito`, che `ModificheService` salta; `app-allegati-ordine` lo mette da solo con
`[segnaModifiche]="false"`. Nell'ordine, nel rimborso e negli annullamenti gli allegati contano ancora.
Nella configurazione il titolo "Messaggio da Mettere in Home" fa da etichetta del campo (senza una seconda scritta).

## Signal forms
I moduli usano i **signal forms** di Angular 22 (`@angular/forms/signals`) al posto di `ngModel`, `FormsModule`,
`FormGroup` e `FormControl`. Lo schema è sempre lo stesso:
```ts
private readonly valori = signal({ numero: '', ente: '' });          // il modello e' un signal
protected readonly modulo = form(this.valori, (campi) => {          // le regole stanno nel form
  required(campi.numero);
  pattern(campi.numero, NUMERO_PATENTE_REGEX);
  maxLength(campi.ente, 100);
}, { submission: { action: async () => this.save() } });            // eseguita solo se il form e' valido
```
```html
<form [formRoot]="modulo">                                           <!-- niente ricaricamento, novalidate -->
  <app-campo [etichetta]="…" [campo]="modulo.numero">
    <input appCampo [formField]="modulo.numero" />
    @switch (primoErrore(modulo.numero)) { @case ('required') { <span campoErrore>…</span> } }
  </app-campo>
  <button class="btn btn-primary btn-xs" type="submit" [disabled]="modulo().invalid()">…</button>
</form>
```
- **Regole nel form, non nel template.** Obbligatorietà, lunghezze, formato e campi bloccati (`disabled(campo, () => …)`)
  si dichiarano nello schema. Sull'elemento con `[formField]` Angular vieta `required`, `name`, `maxlength`, `disabled`:
  li imposta da solo dalle regole (per esempio `maxLength` mette l'attributo `maxlength`, quindi il campo continua a
  non accettare caratteri in più).
- **Messaggi di errore.** `primoErrore(campo)` (`shared/form/campi.ts`) dà il tipo del primo errore (`required`,
  `minLength`, `maxLength`, `pattern`, `email`, …) da usare in uno `@switch`. Come prima, i messaggi compaiono dopo
  che il campo è stato toccato, oppure tutti insieme al primo invio di un form non valido.
- **Valori caricati dal server.** `modulo().reset(valori)` sostituisce i valori e azzera lo stato "toccato" (nuovo
  dipendente, dati appena letti); `this.valori.set(…)` cambia solo i valori.
- **Azioni legate a un campo.** Dove a un campo segue un'altra azione (ricerca per targa, nuova ricerca di date) il
  valore si legge dall'evento del template (`(input)` o `(change)`), così non si dipende dall'ordine con cui il
  campo aggiorna il modello. Per i numeri c'è `numeroDa(evento)` (`shared/form/campi.ts`).
- **Righe modificate in linea** (auto propria, spostamenti dei mezzi, dettagli di spesa): ogni riga in modifica ha il proprio form, creato con
  `form(valori, schema, { injector })`. "Annulla" scarta il form, quindi la riga torna ai valori salvati. Per i
  dettagli di spesa `features/dettagli-spesa/editor-dettaglio.ts` crea bozza e form della riga e converte i testi:
  vuoti nel form (`''`), non compilati verso il server (`null`).

- **Campi di testo: mai `null` nel modello.** Con un modello `null` un `<input>` di testo viene trattato come campo
  numerico (scrivere lettere dà un errore di formato): i testi partono da `''`.
- **Elenchi.** `ElencoBase` riceve dalla pagina `filtri` (il modello), `modulo` e `filtriIniziali()`: "Azzera"
  riporta i filtri ai valori di partenza; tornando con "Chiudi" i filtri salvati rientrano nel modello. I filtri
  che dipendono da un altro (stati che si escludono, "anticipo effettuato") si aggiornano negli eventi
  `(sceltaChange)` delle select e `(cambio)` delle caselle di spunta, che arrivano dopo l'aggiornamento del modello.

- **Ordine e rimborso.** Il form lavora direttamente sul modello della pagina (`form(this.modello, schema)`), che ha
  un tipo dedicato: `OrdineForm` e `RimborsoForm` (nei rispettivi `*.service.ts`). `ordineForm()` e
  `rimborsoForm()` portano i testi scritti a mano a `''` e i numeri a `null`; ogni cambio del modello passa da
  `aggiorna()`, che riapplica la conversione. Al salvataggio il servizio invia i testi vuoti come `null`. Anno e
  numero del mandato dell'anticipo hanno un form a parte (`campiMandato`), che segue il mandato caricato.

Tutte le pagine usano i signal forms: nel progetto non ci sono più `ngModel`, `FormsModule` né `ReactiveFormsModule`.

## Rotte, autenticazione e sessione
- Pagine caricate a richiesta (`loadComponent`): nel bundle iniziale resta solo la shell (intestazione, menu, servizi);
  tutte le pagine, login e home compresi, sono
  file separati che il router scarica in background subito dopo l'avvio (`withPreloading(PreloadAllModules)`), quindi
  la navigazione resta immediata. Con il login a richiesta anche Angular Forms e i componenti dei campi escono dal
  bundle iniziale: 513 KB (~131 KB compressi; erano 578 KB con il login dentro, 1,85 MB prima della migrazione).
  I limiti in `angular.json` (avviso a 900 KB, errore a 1 MB) fanno fallire la build se cresce troppo.
- **Taxi, auto a noleggio e auto propria sono una sola pagina** (`MezzoOrdineComponent`, `app-mezzo-ordine`): le tre
  rotte caricano lo stesso file e passano il mezzo in `data.mezzo` (quarto argomento di `rotta()`); campi, testi e
  indirizzi di ciascun mezzo sono in `CONFIG_MEZZI` (`mezzo-config.ts`). Prima erano tre componenti con lo stesso
  template, compilato tre volte (3 file da 17,6 KB); ora un file solo. L'attributo `data-mezzo` sull'elemento dice
  quale mezzo e' aperto (lo usano i test).
  Tutte le spunte dei motivi, comprese urgenza e trasporto dell'auto propria, si abilitano solo con "Modifica" (prima
  quelle due erano sempre attive). "Chiudi" torna sempre indietro (le modifiche non salvate le chiede la guardia); solo
  una richiesta appena inserita e ancora senza spostamenti chiede di aggiungerne almeno uno. Prima una richiesta gia'
  salvata senza spostamenti dava l'errore anche senza nessuna modifica e non si poteva uscire.
- **Traduzioni**: tolte da `i18n/it.json` ed `en.json` le chiavi che nessuna pagina usa (165 e 166: pagine della
  vecchia applicazione mai migrate come helpdesk, sessioni, tracker e attivazione, segnaposto dei campi, messaggi di
  validazione e pulsanti non piu' presenti). Restano le chiavi composte nel codice: `missione.form.*` (stati del flusso,
  anche quelli scelti dal server), `health.*`, `ordinamento.*` e i testi dei mezzi (`config.i18n + '.title'`, ...).
  I file sono riscritti con la stessa formattazione (4 spazi).
- **Ordine e rimborso: codice comune in un posto solo.** Le voci delle select della parte contabile (CdS, UO, CdR,
  GAE, voci, nazioni, CdS e UO di competenza) sono in `CatenaContabile.opz` e i template le leggono da `contabile.opz.*`;
  il cambio del CdS di competenza e' `CatenaContabile.cambiaCdsCompetenza()`. Le voci di modalita' di pagamento e
  conto sono `opzioneModalitaPagamento` / `opzioneBanca` (`mandato-anticipo.ts`); "l'utente valida per la UO" e'
  `validaPerUo()` (`annullamento-base.ts`, usata anche dall'annullamento dell'ordine). Tolto `run()`, ripetuto in
  cinque file per far rientrare le promesse nella zona di Angular: senza zone.js non serve, si usa `.then()`.
- **Elenco ordini ed elenco rimborsi: parti comuni in `ElencoMissioniBase`** (`features/elenchi/elenco-missioni.ts`,
  sopra `ElencoBase`): stato della riga (respinto), colonne iniziali della tabella (anno, numero, data, utente, stato,
  destinazione, oggetto) e date della missione, stampa ed esportazione Excel con le colonne comuni. Ogni elenco
  dichiara solo i suoi testi (`testi`) e le colonne proprie (anticipo per gli ordini, ordine per i rimborsi).
  Colonne, file e titoli restano gli stessi; un test controlla le intestazioni dell'Excel dei rimborsi.
- Ogni percorso è confrontato con la stessa espressione regolare di ngRoute e nello stesso ordine
  (`core/routing/rotte.ts`): la stessa URL apre la stessa pagina con gli stessi parametri (percorso + query).
- Come ngRoute, la pagina si ricrea quando cambiano i parametri; l'URL si aggiorna subito (`urlUpdateStrategy: 'eager'`).
- A ogni cambio pagina parte `AuthService.valid(ruoli)` (ex `$routeChangeStart`), tranne per `#/logout`; la navigazione
  non viene bloccata, come prima.
- Eventi con gli stessi nomi: `event:auth-loginRequired` → `#/login?redirect=<pagina>`; `loginConfirmed` → pagina
  richiesta o home; `notAuthorized` → `#/error` (`errors.403`); `loginCancelled` → home.
- Richieste dell'autenticazione: 401 con Keycloak salva `KC_REDIRECT` e va a `/sso/login`; la richiesta resta in attesa
  e viene ripetuta dopo il login; 403 con login locale torna a `#/login`.
- F5 non riporta più al login: il token non viene cancellato al caricamento (prima lo faceva `MainController`).

## Cambiamenti visibili e correzioni
- **Spostamenti dei mezzi: "Annulla" scarta le modifiche.** Prima le modifiche fatte su una riga restavano visibili
  dopo "Annulla", anche se non erano state salvate. Ora la riga torna ai valori salvati.
- **Elenchi: "Azzera" riporta ai valori di partenza.** Prima svuotava ogni filtro, compreso "Stati" (che restava
  vuoto invece di "Tutti") e le spunte (che diventavano "non impostate"). Ora "Stati" torna su "Tutti", le spunte
  vengono tolte e gli altri campi si svuotano, come all'apertura della pagina.
- **Ordine di missione: competenza.** La "UO di competenza" (menu a tendina) compare solo dopo aver scelto il "CDS di
  competenza"; se si toglie il CDS si toglie anche la UO. "Dettagli spese presunte" sta sempre subito sotto la UO di
  competenza (o sotto il CDS finché la UO non compare). Prima il pulsante stava fra CDS e UO.
- **"Non inviato" sempre uguale.** Prima lo stato del flusso "Non inviato" era a volte giallo con la penna (come
  "in corso") e a volte grigio con l'orologio, a seconda della tabella. Il server lo manda in due modi: come
  descrizione ("Non Inviato", negli annullamenti) o come chiave di traduzione (`stato-flusso.INS`, negli ordini e
  rimborsi da confermare). Il riconoscimento dal testo trovava la parola "inviat" dentro "Non Inviato" e lo
  classificava "in corso". Ora `codiceFlussoDaTesto` (`shared/stato-documento/stato-documento.ts`) riporta ogni testo
  al codice del flusso (INS, INV, FPF, APP, RUO, ANN), ignorando maiuscole, spazi doppi e spazi non separabili, e
  colore e icona dipendono solo dal codice: "Non inviato" è sempre grigio con l'orologio, in tutte le tabelle della
  home, negli elenchi e nell'intestazione dei documenti.
- **Velocità degli elenchi e delle estrazioni.** Le cause della lentezza erano quattro, tutte nel browser (gli endpoint
  restano gli stessi):
  1. *Scelta del dipendente della UO*: per ogni persona parte una chiamata a SIGLA (`api/rest/terzoPerCompenso`),
     anche centinaia, tutte insieme; il browser ne gestisce 6 per volta e le altre richieste della pagina (es. "Cerca")
     restavano in coda dietro di loro. Ora le chiamate SIGLA sono al massimo 4 alla volta (resta sempre una connessione
     libera per l'utente) e l'elenco finale della UO resta anche nella sessione del browser per 10 minuti: dopo un F5 o
     in un'altra pagina arriva subito, senza nessuna chiamata. All'uscita (Disconnetti) viene cancellato.
  2. *Tabella dei risultati*: al primo disegno la tabella mostrava per un attimo **tutte** le righe (il paginatore si
     collegava dopo); con centinaia di ordini era il passaggio più lento. Ora disegna solo la pagina fin dall'inizio e
     riusa le righe quando si cambia pagina o ordinamento (`trackBy` sull'id).
  3. *Export Excel*: ExcelJS (≈1 MB) si scaricava solo al clic. Ora si scarica in anticipo, quando il browser è libero,
     appena compaiono i risultati, e comunque mentre si cercano i nomi degli utenti; i nomi (`api/account-info`) si
     chiedono al massimo 4 alla volta; il foglio usa stili condivisi invece di un oggetto nuovo per cella. Durante la
     preparazione compare la barra "Operazione in corso".
  4. Il resto del tempo dipende dal backend (query degli elenchi, risposte di SIGLA): vedi la miglioria lato server
     in fondo a [Prima del merge](#prima-del-merge-prove-con-il-backend-vero).
- **Lingua inglese.** Nel menu "Lingua" ci sono Italiano ed English; la scelta resta nel cookie `NG_TRANSLATE_LANG_KEY`
  come prima e imposta l'attributo `lang` della pagina. `i18n/en.json` traduce tutte le chiavi di `it.json` (un test lo
  controlla); paginatore e conteggio dei risultati seguono la lingua. Restano in italiano i dati e i messaggi che
  arrivano dal server (stati, errori, FAQ), le voci dei filtri a scelta fissa e alcune scritte delle pagine di lavoro
  scritte direttamente nel template.
- **"Chiudi" riporta all'elenco.** Aprendo un documento da un elenco (ordini, rimborsi, ordini da rendere definitivi)
  si ricorda da quale elenco e quale documento; "Chiudi" torna a quell'elenco con gli stessi filtri, la stessa UO o
  dipendente, la stessa ricerca e la stessa pagina, anche se nel documento ci si è spostati in altre pagine (prima
  `history.back()` poteva tornare nel posto sbagliato, e "da rendere definitivi" non ripristinava i filtri). Aperto dalla
  home, "Chiudi" torna alla home come prima.
- **Date del server e tabelle sempre complete.** Il server manda le `LocalDate` (es. la data di inserimento) come
  testo `gg/mm/aaaa` (`MyObjectMapperProvider`), le date con ora in ISO. Il browser legge `03/12/2026` come 12 marzo e
  non riesce a leggere `28/11/2026`: nelle tabelle la data appariva invertita e, alla prima data con giorno > 12, il pipe
  `date` lanciava un errore che fermava il disegno (righe con solo Anno e Numero, paginatore "0 di 0", campi mancanti
  nella home). Ora `leggiData` (`core/date/date-utils.service.ts`) riconosce `gg/mm/aaaa [hh:mm[:ss]]`, ISO e
  millisecondi; `formattaData` e il pipe `dataIt` (che sostituisce `date` in tutti i template e non lancia mai
  eccezioni) la usano per la visualizzazione, la tabella per l'ordinamento delle colonne data; lo stesso per le date
  nei messaggi di conferma degli annullamenti. L'export Excel le leggeva gia' correttamente.
  Nella home i riquadri compaiono tutti insieme a ricerche finite, con una barra di avanzamento (n/4).
  Se non ci sono documenti, al posto di "Flussi su Missioni Regolari" compare "Nessun documento in lavorazione per
  questa Unità Organizzativa" (`main.subtitle_ok`, anche in inglese).
- **"Chiudi" torna alla schermata subito precedente.** Dal documento aperto da un elenco si torna all'elenco con
  filtri, UO/dipendente e pagina di prima (anche dopo essere passati da mezzi o dettagli di spesa); da mezzi, dettagli
  di spesa, anticipo, note di rilascio e annullamenti si torna alla pagina da cui si e' arrivati (prima gli
  annullamenti tornavano sempre alla home). Se non c'e' una pagina precedente (indirizzo aperto direttamente) si va
  alla home (`tornaIndietro()` in `core/elenchi/stato-elenco.service.ts`). Dopo il primo salvataggio di un ordine,
  rimborso o annullamento nuovo l'indirizzo con il numero sostituisce quello della pagina vuota invece di aggiungersi
  alla cronologia (`sostituisciIndirizzo`), cosi' "Chiudi" non ripropone il modulo vuoto.
- **Dettagli di spesa: ricerca del tipo e modifica solo in "Inserito".** La tendina "Tipologia spesa" (ordine e
  rimborso) ha di nuovo il campo di ricerca in cima, come la ui-select di prima: cerca nella descrizione e nel codice
  senza badare a maiuscole e accenti (`shared/select-ricerca/select-tipo-spesa.component.ts`). Le spese si
  aggiungono, modificano ed eliminano solo con il documento in stato "Inserito" (da confermare), sia per l'ordine sia
  per il rimborso: confermato (anche con la firma ancora aperta), definitivo, annullato o approvato = sola lettura.
  **Cambio di regola richiesto:** prima il rimborso restava modificabile da confermato finche' la firma non era
  avanzata (`impostadisabilitaRimborsoMissione`). Finche' il documento non e' caricato le spese sono in sola lettura.
  Dall'ordine, "Dettagli spese presunte" passa ora le date della missione nell'indirizzo come `aaaa-mm-ggThh:mm:ss`
  (`dataOraLocale` in `core/date`, la stessa del rimborso): prima vi finiva il testo della Date
  ("... (Ora standard dell'Europa centrale)"), le cui parentesi il router di Angular legge come uscite secondarie,
  e la modalita' `N` si perdeva: la pagina si apriva senza il pulsante per aggiungere le spese.
- **FAQ dal manuale.** Il contenuto delle FAQ è ricavato dal manuale "Linee guida gestione missioni ISS" (versione 4,
  4 dicembre 2026, lo stesso da caricare nella pagina Manuali): 47 domande e risposte in
  `src/main/resources/it/cnr/missioni/sourceData/faq.json`, con le categorie che seguono i capitoli del manuale
  (finalità e ruoli, ordine, autorizzazioni aggiuntive, validazione, anticipo, rimborso, SIGLA, annullamento, stati,
  flusso delle firme). Ogni risposta termina con "Linee guida § X", che la pagina mostra come collegamento alla pagina
  Manuali. Le vecchie FAQ (riferite all'applicativo CNR) sono state tolte; le note interne del documento ("da definire",
  appunti di riunione) non sono riportate. Il formato del file non cambia (tipo, anomalia, risposta), quindi il backend
  resta com'è. Se il manuale cambia, si aggiorna `faq.json` e si ricarica con Gestione → Aggiorna Configurazione
  (se in produzione il file è esterno, va aggiornato quello).
  La pagina: ricerca nel testo (senza badare a maiuscole e accenti) con le parole evidenziate, filtro per capitolo con
  il numero di domande, "Apri tutte" / "Chiudi tutte", conteggio dei risultati, rimando ai Manuali.
- Accessibilità (WCAG 2.1 AA, controllata con axe-core su tutte le pagine utente e sugli stati principali delle pagine di lavoro):
  lo zoom è consentito (`viewport` senza `maximum-scale`/`user-scalable=no`); link "Salta al contenuto" al primo Tab, che porta il
  fuoco sulla pagina (`<main id="contenuto">`); anello di fuoco di Bootstrap Italia su collegamenti e
  pulsanti e riga blu di 2px sui campi, visibili solo da tastiera; piede con contrasto adeguato (prima `#999`, 2,8:1);
  il nastro "Development" è nascosto ai lettori di schermo.
- Accessibilità, seconda parte:
  - **Titolo della finestra per ogni pagina** (WCAG 2.4.2): `TitoloPaginaService` (`core/ui`, creato all'avvio in
    `app.config.ts`) usa il primo titolo h1/h2 dentro `<main>`, gia' tradotto e con nomi e numeri ("Auto di Rossi
    Mario - Missioni"); in home "Home - Missioni". Segue i cambi del testo (dati caricati dopo, cambio di lingua). Le
    note di rilascio hanno ora il loro titolo ("Note di rilascio").
  - **Annunci ai lettori di schermo** (`AnnunciService`, regione aria-live di CDK): dopo una navigazione si annuncia il
    nome della pagina; dopo una ricerca negli elenchi il numero dei risultati ("2 risultati", "Nessun risultato"). Un
    messaggio che arriva mentre il titolo della pagina e' in attesa si annuncia insieme ("Elenco ordini di missione. 2
    risultati"). Esiti dei salvataggi (notifiche), errori (finestre e riepilogo) e stato del salvataggio avevano gia' la
    loro regione `aria-live`/`role`.
  - **Fuoco non coperto** (WCAG 2.4.11): nelle pagine con la barra dei pulsanti fissa in fondo (ordine, rimborso,
    mezzi, anticipo) `scroll-padding-bottom` lascia lo spazio della barra, cosi' il campo raggiunto con Tab non le
    finisce sotto (`aspetto.scss`).
  - **Controlli automatici** (`e2e/accessibilita.spec.ts`): axe anche su ordine nuovo, ordine con il riepilogo degli
    errori, ordine in sola lettura, rimborso salvato, dettagli spese del rimborso, elenco con filtri avanzati e filtri
    attivi, annullamento rimborso, cambio password e finestra "Esci senza salvare"; un test passa con Tab ordine,
    elenco, taxi e dettagli e controlla che ogni elemento cambi aspetto col fuoco (lo facevano gia' tutti, compresi
    caselle, select con ricerca, date e indice delle sezioni); un altro che il campo con il fuoco non sia coperto dalla
    barra fissa.
- Icone SVG di Bootstrap Italia al posto di glyphicon e Font Awesome in menu, pulsanti, campi, elenchi e messaggi.
- Tutte le pagine con Bootstrap Italia: intestazione con menu a tendina (sotto 992px di finestra pannello laterale), finestre dei
  messaggi (modale), campi, select e date native, tabelle con ordinamento e paginazione, banner intero in home e sopra il login.
- Ordine: "Chiudi" sempre in basso a sinistra; CUP, note, presidenza e spese presunte in sola lettura fuori dallo stato
  *Inserito*; dettagli spese presunte solo consultabili fuori da *Inserito*; pulsanti dei mezzi incompatibili disabilitati davvero.
- Elenchi: "Azzera filtri", intervalli di date con due campi data affiancati; i filtri si ripristinano tornando con "Chiudi".
- Dipendenti della UO più veloci: persone e direttore in parallelo, cache dei controlli SIGLA per codice fiscale ed
  elenco per UO (10 minuti); il campo compare a elenco completo; ricerca per parole in qualsiasi ordine, senza accenti.
- Correzioni di errori della vecchia vista: home ("Rimborsi approvati" e "Da rendere definitivi" leggevano elenchi
  sbagliati); menu Anagrafiche vuoto; messaggi `ui.success` inesistenti → `ok_message`; "Nessun allegato" mai mostrato;
  messaggio "spesa anticipata" mai mostrato; `reloadUoWork` con una sola UO; chiamate SIGLA senza parametri evitate;
  Health mostrava sempre l'errore di `mail`; dump dei thread non funzionante; UO senza persone restituiva un oggetto
  invece di un elenco vuoto; "Annulla" in Auto propria ora ripristina i valori.
- Testi tradotti con HTML (es. "**Accesso Fallito!** Verifica i dati inseriti e riprova." al login sbagliato): si
  applica la formattazione e i tag non si vedono più (`[innerHTML]`, sanitizzato da Angular), anche nel messaggio della
  pagina di errore. Gli altri messaggi con HTML (account, configurazione, auto propria, finestre dei messaggi) lo facevano già.
- Annullamenti: il riepilogo mostra i codici dei dati finanziari senza descrizione SIGLA; tolti pulsanti e allegati che
  chiamavano funzioni inesistenti.

## Assistente (senza intelligenza artificiale, gratuito)

Il pulsante dell'assistente (un cerchio con l'icona in basso a destra; la scritta "Assistente" compare passandoci sopra o con il fuoco) compare per ogni utente collegato. Il pannello si apre al clic e si chiude con la X, con Esc, cliccando fuori o aprendo una pagina da una risposta; la conversazione resta (ultimi 30 messaggi, nella sessione del browser). Risponde **nel browser, senza intelligenza
artificiale e senza costi** (`features/assistente/assistente-locale.ts`): nessuna chiave, nessun servizio esterno e
nessuna modifica al backend.

- nella conversazione vuota propone 13 domande frequenti in 4 gruppi (documenti, ordine e autorizzazioni, rimborso,
  annullamenti/firme/stati); ogni risposta puo' proporre altre domande o scelte come pulsanti (solo sull'ultima);
- capisce la richiesta dai concetti della frase: sinonimi (es. "scontrini" = giustificativi, "macchina" = auto,
  "missione"/"trasferta" = ordine), italiano e inglese, piccoli errori di battitura corretti sulle parole delle FAQ;
- FAQ (`api/rest/config/faq`, lette una volta): risponde con una FAQ solo se e' chiaramente la piu' vicina; se piu'
  FAQ si equivalgono chiede "quale di queste domande e' la tua?"; se la domanda parla di qualcosa che nessuna FAQ
  tratta o non e' chiara, non risponde a caso ma propone gli argomenti ("Domande frequenti: rimborso", ...);
- richieste a meta' ("voglio annullare", "i miei documenti", "rimborso") diventano una scelta con pulsanti;
- riassume gli ultimi ordini o rimborsi dell'utente con gli elenchi gia' usati dall'applicazione (anno corrente,
  se vuoto l'anno prima), con i pulsanti per aprirli; capisce i filtri: stato ("in firma", "respinti",
  "definitivi", "annullati"...), destinazione ("ordini per Milano"), anno ("nel 2025", "l'anno scorso"),
  numero ("ordine 2026/5", con il suo stato), "il mio ultimo rimborso", "quanti ordini ho fatto nel 2025?"
  (con un filtro senza anno cerca nell'anno corrente e in quello prima);
- ricorda la conversazione (contesto nella sessione del browser): "apri il secondo", "aprilo", "il primo" (tra le
  domande proposte), "e i rimborsi?", "solo quelli in firma", "e nel 2025?", "e per il taxi?" (riprende la domanda
  di prima con il nuovo argomento), "no, non e' questa" (propone le altre FAQ vicine), "grazie";
- FAQ pesate per rarita' delle parole (IDF): le parole comuni contano meno, a parita' vince la FAQ dello stesso tipo
  di domanda (come/quando/chi/perche'/dove);
- nuovo ordine guidato: da "prepara un nuovo ordine", "ordine per Milano dal 10/03 al 12/03" o "devo andare a Roma"
  chiede cio' che manca (destinazione, date, mese se si scrive solo "dal 10 al 12", Italia o estero se la citta'
  non e' nota: capoluoghi e citta' italiane principali, Paesi e citta' estere sono riconosciuti), capisce i giorni
  della settimana ("da lunedi' a mercoledi'", "settimana prossima"), oggi/domani, la durata ("per 3 giorni") e gli
  orari ("dalle 9 alle 18", "rientro alle 20"; altrimenti 08:00-19:00), rifiuta date
  passate o invertite, accetta correzioni ("destinazione Torino") e alla fine apre il nuovo ordine precompilato.
  Lo stato della preparazione resta nella sessione del browser con la conversazione.

Test: `features/assistente/assistente.spec.ts`, `e2e/assistente.spec.ts`.

## Test
`npm run build && PW_CHROMIUM_PATH=/opt/pw-browsers/chromium npm run e2e -- --trace off`, oppure `npm run verifica`
per lint, test unitari, tipi degli e2e, build ed e2e in un solo comando.
26 file in `e2e/` (174 test, circa 2 minuti; i test girano con `reducedMotion: 'reduce'`, tranne `movimento.spec.ts`): avvio, login/menu/lingua (compreso il menu SSO del CNR con Keycloak, simulato),
rotte e sessione, home, elenchi, ordine, mezzi, rimborso, dettagli spese, annullamenti, anagrafiche, amministrazione,
account (impostazioni, password, registrazione), servizi comuni, dipendenti, accessibilità (axe-core e tastiera), librerie (ExcelJS a richiesta con
verifica del file xlsx, marked, swagger-ui 5 con token e avviso senza `/v3/api-docs`, plugin Bootstrap), prestazioni, inglese e FAQ
(tabella con 600 ordini, chiamate SIGLA al massimo 4 insieme, cache dopo F5, traduzioni complete, ricerca nelle FAQ). I servizi si raggiungono con
`window.missioni.get('ProxyService' | 'Session' | 'sessione' | 'ui' | 'Router' | …)`.

Snellimento degli e2e (da 194 a 162 test, da circa 2 min 50 s a 2 min, con la stessa copertura):
- accessibilità: i controlli axe sono raggruppati (una pagina dopo l'altra nella stessa sessione, con l'elenco di
  tutti i problemi trovati) invece di un test per pagina, e senza attese fisse;
- doppioni accorpati: impostazioni, password e registrazione (`account.spec.ts`, prima anche in `amministrazione.spec.ts`),
  Disconnetti (`rotte-autenticazione.spec.ts`), pulsante del login (`login-menu.spec.ts`), F5 e sessione scaduta
  (`rotte-autenticazione.spec.ts`), note di rilascio (`librerie.spec.ts`), FAQ e redirect al login (tolti da `smoke.spec.ts`,
  già coperti altrove), pagine principali senza errori in un solo test.
Correzione trovata così: la barra di avanzamento senza etichetta ora ha il nome "Caricamento in corso" per i lettori di schermo
(regola axe `aria-progressbar-name`).

Le schermate delle pagine principali (1280 px) non fanno parte degli e2e: `npm run schermate`
(script `scripts/schermate/schermate.spec.ts`, configurazione `playwright.schermate.config.ts`) le salva in
`target/schermate`, oppure nella cartella indicata con `SHOTS=/percorso/cartella`.
Le schermate sono state confrontate prima/dopo l'ultima tranche: identiche al pixel.

Test unitari: `npm test` (31 file, 139 test, ~3 s; `npm run test:coverage` con soglie minime in `angular.json`). Coprono i servizi di `core/` (rotte e controllo dei ruoli,
token e sua scadenza, interceptor di autenticazione ed errori, eventi di login, sessione e `sessionStorage`,
stato globale con signals, cache del `ProxyService` (anche nella sessione del browser) e coda delle chiamate SIGLA, export Excel, finestre di `UiService`, lingua e cookie, date)
e le funzioni pure delle pagine (dettagli di spesa, sola lettura di ordine e rimborso, targhe e patenti,
robustezza della password, ordinamento e filtri dell'amministrazione, date degli audit, data dell'ultima release,
markdown delle note di rilascio, ricerca ed evidenziazione delle FAQ).
I test descrivono il comportamento attuale, compreso quello ereditato (es. `forzaPassword`, l'elenco vuoto in cache).

Lint: `npm run lint`. Configurazione in `eslint.config.js` (regole consigliate di ESLint, typescript-eslint e
angular-eslint, accessibilità dei template). Le poche segnalazioni sono state risolte senza cambiare logica
(import non usato, regex equivalente, commenti nei metodi vuoti che le sottoclassi ridefiniscono); dove il codice
replica il vecchio comportamento la regola è disattivata sulla singola riga con il motivo (`any` dei dati utente
del server, dichiarazioni di `auth.service.ts`). Nei template `!= null` è ammesso (controlla null e undefined) e
l'`autofocus` del campo utente del login resta.

## Prima del merge: prove con il backend vero
Tutto è provato con il backend simulato. Queste prove servono con il backend vero (profilo `dev` o un ambiente di
test), perché dipendono da servizi esterni che qui non si raggiungono. Per ognuna è indicato cosa coprono già i test.

| # | Prova | Come | Atteso | Già coperto dagli e2e |
|---|---|---|---|---|
| 1 | Login con utente e password | `#/login`, credenziali vere | home, nome in alto, menu per ruolo | form, errore credenziali, ritorno alla pagina richiesta |
| 2 | Login Keycloak | profilo con `keycloakEnabled`, aprire `/` | redirect a `/sso/login`, ritorno in home senza form | form nascosta, flusso `current-account` |
| 3 | Menu SSO del CNR | dopo il punto 2 | pulsanti "app" e "utente" nella barra di navigazione, popover che si apre | stub con popover Bootstrap: aggancio a `#navbar-collapse > ul` e apertura |
| 4 | Logout Keycloak | menu utente SSO → esci | `/sso/logout` | logout locale |
| 5 | Upload allegati | ordine, dettaglio rimborso, annullamento rimborso: "Aggiungi allegato" | file nell'elenco, scaricabile | URL e parametri della chiamata |
| 6 | Stampe e zip | elenco ordini → stampa; ordine → "Scarica" | PDF e zip si aprono | niente `token` nell'URL di stampa e zip (cookie) |
| 7 | Export Excel | elenco ordini o rimborsi → Excel | file `.xlsx` corretto | contenuto del file con ExcelJS |
| 8 | swagger-ui | menu Admin → API | elenco delle API da `/v3/api-docs` (springdoc); "Try it out" autenticato | v3, avviso se manca, header `Authorization` |
| 8b | Amministrazione | da admin: Metrics, Health, Configuration, Logs (cambio livello), Audits dopo un login | dati del server in tutte le pagine | conversione delle risposte di `/management/*` |
| 9 | Note di rilascio | home → link alla versione | testo formattato come prima | titoli, grassetto, elenchi |
| 11 | Velocità | UO con molti dipendenti: scegliere la UO, poi F5 e di nuovo la UO; elenco con molti ordini → Excel | la seconda volta l'elenco è immediato; tabella ed export rapidi | 600 righe, coda SIGLA, cache, precaricamento ExcelJS |
| 12 | Inglese e FAQ | menu Lingua → English; pagina FAQ | menu ed elenchi in inglese; 47 FAQ del manuale per capitolo, con § | traduzioni complete, ricerca e categorie |
| 13 | Build Maven | `mvn -Pprod package` | war con `target/www` | `npm run build` |

Se la prova 3 fallisce perché lo script SSO usa un plugin Bootstrap non incluso, aggiungerlo in `angular.json`
(`node_modules/bootstrap/js/<plugin>.js` in "scripts", con `"bundleName": "sso-cnr"` e `"inject": false`), oppure rimettere `node_modules/bootstrap/dist/js/bootstrap.js`.

Possibile miglioria lato server: un endpoint che controlli tutti i codici fiscali di una UO in una sola chiamata.

## Merge in master
Il branch contiene solo il frontend nuovo, `FrontendDocumentRootConfiguration.java` e le modifiche a `pom.xml`;
nessun endpoint cambia, quindi frontend e backend si possono rilasciare insieme senza passi di migrazione dei dati.
1. Prove della tabella qui sopra.
2. `npm ci && npm run lint && npm test && npm run build && npm run e2e` (o la build Maven, che esegue `npm ci` e la build).
3. Merge del branch in `master` e rilascio come di consueto (`mvn -Pprod package`).
Con il login con password serve un nuovo accesso dopo l'aggiornamento (il token passa in un cookie HttpOnly); sessione e cookie della lingua hanno lo stesso formato.

## Come si aggiunge una pagina
1. Componente standalone in `app/features/<area>/` (`CAMPI` per i campi, `TranslatePipe`, `<app-icona>` per le icone, pulsanti `btn`); i moduli con
   i signal forms (vedi "Signal forms").
2. Una riga in `app/app.routes.ts`: `rotta('/percorso/:id?', () => import('./features/area/pagina.component').then((m) => m.PaginaComponent), [USER_ROLES.user])`
   (la pagina diventa un file separato, scaricato in background dopo l'avvio).
3. Servizi con `inject()`: `UiService`, `ProxyService`, `DateService`, `SessioneAppService`, `StatoElencoService`, …
   Barra "Operazione in corso": `session.setRootValue('salvataggio', true/false)`; parametri: `session.routeParams()`.
4. Un test in `e2e/`.

## Indirizzi REST con la barra finale (Spring Boot 3)

Da Spring Boot 3 (Spring 6) un indirizzo con la barra finale non corrisponde più all'endpoint senza barra:
`POST api/rest/config/message/` rispondeva 404 e l'invio del messaggio per la home (pagina Configurazione) andava in
errore. Il frontend ora chiama `api/rest/config/message`. Il backend di prova degli e2e (`e2e/mock-backend.ts`) risponde
404 a ogni indirizzo `/api/...` che finisce con la barra, tranne il proxy (`ProxyResource` è mappato anche come
`api/proxy/{app}/`), così un caso simile fa fallire i test.
