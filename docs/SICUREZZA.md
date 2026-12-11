# Sicurezza: token, CSRF, CSP e limiti noti

## Token di accesso: cookie HttpOnly
Con il login con utente e password il JWT **non è più leggibile da JavaScript**:
- `POST /oauth/token` (`OAuthCompatibilityResource`) imposta il cookie `missioni_token` (`TokenCookie`):
  `HttpOnly`, `SameSite=Strict`, `Secure` quando la richiesta arriva in HTTPS (anche dietro proxy, con
  `X-Forwarded-Proto: https`), `Path` = context path dell'applicazione, durata = validità del token.
- Il corpo della risposta contiene ancora `access_token` ed `expires_in` per i client delle API, ma il frontend salva
  solo la scadenza (`localStorage['accesso'] = {expires_at}`, `core/auth/access-token.service.ts`) per sapere se la
  sessione con password è attiva. La vecchia chiave `localStorage['token']` viene cancellata all'avvio: dopo
  l'aggiornamento serve **un nuovo accesso**, una volta sola.
- Il cookie vale in tutte le schede: i link delle email (`#/ordine-missione/{id}`, scheda nuova) restano collegati.
- `POST /api/logout` cancella il cookie (`Max-Age=0`). Il logout del frontend lo chiama.
- Link di stampa, zip, allegati, manuali e upload **non mettono più il token nell'URL** (niente token nei log del proxy,
  nella cronologia del browser o nell'header `Referer`).
- Swagger (menu Admin → API) usa lo stesso cookie.
- Con il login Keycloak nulla cambia: la sessione è quella del backend (`/sso/login`).

### Ordine di lettura del token nel backend (`JWTFilter`)
1. `Authorization: Bearer <jwt>`: per i client delle API, sempre accettato;
2. cookie `missioni_token`: per i metodi sicuri (GET, HEAD, OPTIONS, TRACE) sempre; per POST/PUT/PATCH/DELETE
   **solo con l'header `X-Requested-With`** (protezione CSRF, vedi sotto);
3. parametro `?token=`: ripiego per compatibilità con client esterni che lo usano ancora. Il frontend non lo manda
   più. Ogni uso scrive nel log un avviso `Token nel parametro ?token= (da eliminare): GET /percorso da=<IP>
   user-agent="..." referer=si|no` (mai il valore del token). Cercalo con `grep "da eliminare"` nel log applicativo:
   se dopo qualche settimana compaiono solo browser (pagine del vecchio frontend rimaste aperte) e nessun
   client automatico (curl, python, Java...), il ripiego va tolto da `JWTFilter.resolveToken`.

### CSRF
Con un cookie inviato in automatico serve una protezione contro le richieste partite da altri siti:
- `SameSite=Strict`: il browser non manda il cookie su richieste nate da un altro sito;
- per i metodi che modificano dati il cookie vale solo se c'è l'header `X-Requested-With`, che il frontend aggiunge
  a ogni chiamata al backend (`auth-token.interceptor.ts`). Un form o un link di un altro sito non può impostare
  header, e una `fetch` da un'altra origine con un header personalizzato richiede un preflight CORS, che il backend
  non autorizza (non c'è configurazione CORS).

### Segreto di firma
`TokenProvider` firma i token con `jhipster.security.authentication.oauth.secret` (predefinito `mySecretOAuthSecret`,
allungato a 32 byte se piu' corto). Chiunque conosca il segreto puo' fabbricare token validi per qualsiasi utente: il
valore predefinito e' nel codice, quindi in un ambiente raggiungibile da altri va impostato un valore casuale lungo
(per esempio `openssl rand -base64 48`), da variabile d'ambiente o secret, non nel repository.

### Rischio residuo
Un XSS non può più rubare il token, ma può ancora fare chiamate dalla pagina finché la sessione è aperta. Per questo
restano importanti: niente `[innerHTML]` con dati non fidati (guardia in `e2e/testi-html.spec.ts`) e la CSP sotto.

## Content Security Policy
`index.html` contiene una CSP di base:
```
object-src 'none'; base-uri 'self'; form-action 'self'
```
(niente plugin, niente `<base>` esterni, invio di form solo verso l'applicazione).

**Gli script non sono ristretti.** Con l'accesso Keycloak l'applicazione carica lo script del CNR
`create-cnr-sso-menu.js` (menu SSO, `core/auth/menu-sso-cnr.ts`), che costruisce i pulsanti con jQuery e i popover di
Bootstrap 3 e può usare link `javascript:` e gestori inline. Con una CSP `script-src` restrittiva (per esempio quella
generata dall'opzione `security.autoCsp` di Angular, con `strict-dynamic`) il browser li blocca: lo abbiamo verificato
con il test e2e "login con Keycloak … popover", che con `autoCsp` attivo fallisce.

Per restringere gli script:
1. verificare con il login Keycloak reale (rete CNR) se lo script del CNR usa davvero `javascript:` o gestori inline
   (console del browser: errori "Refused to execute …");
2. se non li usa, attivare in `angular.json` → `build.options`:
   ```json
   "security": { "autoCsp": true }
   ```
   e aggiungere a `script-src` l'host dello script del CNR; poi `npm run build && npm run e2e`;
3. altrimenti la CSP va impostata come header dal backend (o dal proxy) con le eccezioni necessarie, solo dove serve.

## Altri punti noti del backend
- `MissioniSecurityConfiguration` manda `X-Frame-Options: SAMEORIGIN` (prima l'intestazione era disattivata, un
  avanzo del template JHipster per la console H2): nessun altro sito può inserire Missioni in un iframe. Nel codice non
  ci sono iframe né integrazioni che ne abbiano bisogno; la console H2 usa frame dello stesso dominio e continua a
  funzionare. Con il profilo `keycloak` questa configurazione non è attiva (`@Profile("!keycloak")`): le intestazioni
  sono quelle della configurazione di sicurezza della libreria Keycloak.
- Le dipendenze sono controllate in CI con `npm audit --omit=dev --audit-level=high`. Restano segnalazioni moderate
  su Bootstrap 3 (solo CSS e menu SSO, non più aggiornato) e su pacchetti di sviluppo.
