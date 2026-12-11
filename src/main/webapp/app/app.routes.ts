import { Routes } from '@angular/router';

import { USER_ROLES } from './core/costanti/costanti';
import { rotta } from './core/routing/rotte';
import { LoginComponent } from './features/login/login.component';

const tutti = [USER_ROLES.all];
const utente = [USER_ROLES.user];
const admin = [USER_ROLES.admin];

/**
 * Rotte dell'applicazione, con i ruoli ammessi per ciascuna. Gli indirizzi sono nel formato #/percorso (withHashLocation in app.config.ts).
 * Solo il login e' nel bundle iniziale; le altre pagine, home compresa, sono file separati, caricati alla prima
 * apertura o in background subito dopo l'avvio (withPreloading in app.config.ts). Cosi' chi arriva al login o a
 * un link diretto non scarica le tabelle, i chip e le select della home.
 */
const home = () => import('./features/home/home.component').then((m) => m.HomeComponent);
export const routes: Routes = [
  rotta('/', home, tutti),
  rotta('/manual', () => import('./features/manual/manual.component').then((m) => m.ManualComponent), utente),
  rotta('/release', () => import('./features/release-notes/release-notes.component').then((m) => m.ReleaseNotesComponent), utente),
  rotta('/faq', () => import('./features/faq/faq.component').then((m) => m.FaqComponent), utente),
  rotta('/login', LoginComponent, tutti),
  rotta('/error', () => import('./features/error-page/error-page.component').then((m) => m.ErrorPageComponent), tutti),
  rotta('/register', () => import('./features/account/register.component').then((m) => m.RegisterComponent), tutti),
  rotta('/settings', () => import('./features/account/settings.component').then((m) => m.SettingsComponent), utente),
  rotta('/password', () => import('./features/account/password.component').then((m) => m.PasswordComponent), utente),
  rotta('/metrics', () => import('./features/amministrazione/metrics.component').then((m) => m.MetricsComponent), admin),
  rotta('/health', () => import('./features/amministrazione/health.component').then((m) => m.HealthComponent), admin),
  rotta('/configuration', () => import('./features/amministrazione/configuration.component').then((m) => m.ConfigurationComponent), admin),
  rotta('/logs', () => import('./features/amministrazione/logs.component').then((m) => m.LogsComponent), admin),
  rotta('/audits', () => import('./features/amministrazione/audits.component').then((m) => m.AuditsComponent), admin),
  rotta('/config', () => import('./features/config/config.component').then((m) => m.ConfigComponent), utente),
  rotta('/autoPropria', () => import('./features/anagrafiche/auto-propria.component').then((m) => m.AutoPropriaComponent), utente),
  rotta('/datiPatente', () => import('./features/anagrafiche/dati-patente.component').then((m) => m.DatiPatenteComponent), utente),
  rotta('/ordine-missione/:idMissione?/:validazione?', () => import('./features/ordine-missione/pagina/ordine-missione.component').then((m) => m.OrdineMissioneComponent), utente),
  rotta('/rimborso-missione/:idMissione?/:validazione?', () => import('./features/rimborso-missione/pagina/rimborso-missione.component').then((m) => m.RimborsoMissioneComponent), utente),
  rotta('/elenco-ordini-missione', () => import('./features/elenchi/elenco-ordini.component').then((m) => m.ElencoOrdiniComponent), utente),
  rotta('/annullamento-ordine-missione/:idMissione?/:validazione?', () => import('./features/annullamenti/annullamento-ordine.component').then((m) => m.AnnullamentoOrdineComponent), utente),
  rotta('/annullamento-rimborso-missione/:idMissione?/:validazione?', () => import('./features/annullamenti/annullamento-rimborso.component').then((m) => m.AnnullamentoRimborsoComponent), utente),
  rotta('/ordini-missione-da-rendere-definitivi', () => import('./features/elenchi/ordini-da-rendere-definitivi.component').then((m) => m.OrdiniDaRendereDefinitiviComponent), utente),
  rotta('/elenco-rimborsi-missione', () => import('./features/elenchi/elenco-rimborsi.component').then((m) => m.ElencoRimborsiComponent), utente),
  rotta('/rimborso-missione/rimborso-missione-dettagli/:idRimborsoMissione/:validazione?/:inizioMissione/:fineMissione', () => import('./features/dettagli-spesa/rimborso-dettagli.component').then((m) => m.RimborsoDettagliComponent), utente),
  rotta('/ordine-missione/ordine-missione-dettagli/:idOrdineMissione/:validazione?/:inizioMissione/:fineMissione', () => import('./features/dettagli-spesa/ordine-dettagli.component').then((m) => m.OrdineDettagliComponent), utente),
  rotta('/ordine-missione/auto-propria/:idOrdineMissione/:validazione?', () => import('./features/ordine-missione/mezzi/auto-propria-ordine.component').then((m) => m.AutoPropriaOrdineComponent), utente),
  rotta('/ordine-missione/richiesta-anticipo/:idOrdineMissione/:validazione?', () => import('./features/ordine-missione/anticipo/richiesta-anticipo.component').then((m) => m.RichiestaAnticipoComponent), utente),
  rotta('/ordine-missione/taxi/:idOrdineMissione/:validazione?', () => import('./features/ordine-missione/mezzi/taxi-ordine.component').then((m) => m.TaxiOrdineComponent), utente),
  rotta('/ordine-missione/autoNoleggio/:idOrdineMissione/:validazione?', () => import('./features/ordine-missione/mezzi/auto-noleggio-ordine.component').then((m) => m.AutoNoleggioOrdineComponent), utente),
  rotta('/logout', () => import('./features/login/logout.component').then((m) => m.LogoutComponent), tutti),
  // otherwise: qualsiasi altro indirizzo apre la home
  { ...rotta('/', home, tutti), matcher: (segmenti) => ({ consumed: segmenti }) },
];
