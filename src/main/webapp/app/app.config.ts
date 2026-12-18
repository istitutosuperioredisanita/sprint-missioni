import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { DEFAULT_DIALOG_CONFIG } from '@angular/cdk/dialog';
import {
  PreloadAllModules,
  RouteReuseStrategy,
  provideRouter,
  withHashLocation,
  withInMemoryScrolling,
  withPreloading,
  withRouterConfig,
  withViewTransitions,
  type ViewTransitionInfo,
} from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';

import { routes } from './app.routes';
import { authModuleInterceptor } from './core/auth/interceptors';
import { authTokenInterceptor } from './core/auth/interceptors';
import { appErrorInterceptor } from './core/http/app-error.interceptor';
import { LinguaService } from './core/i18n/lingua.service';
import { ScorciatoieService } from './core/ui/scorciatoie.service';
import { TitoloPaginaService } from './core/ui/titolo-pagina.service';
import { ModificheService } from './core/routing/modifiche-non-salvate';
import { RicreaPaginaStrategy } from './core/routing/rotte';

/** Niente transizione tra le pagine per chi ha chiesto al sistema di ridurre il movimento. */
let transizioneInCorso: ViewTransition | null = null;

/**
 * Transizione tra le pagine: saltata con il movimento ridotto; se parte una navigazione mentre la precedente
 * e' ancora in transizione (indirizzi cambiati di seguito, "Chiudi" ripetuto), la precedente si chiude subito
 * cosi' le due non si sovrappongono.
 */
export function saltaSeMovimentoRidotto({ transition }: ViewTransitionInfo): void {
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
    transition.skipTransition();
    return;
  }
  transizioneInCorso?.skipTransition();
  transizioneInCorso = transition;
  transition.finished.finally(() => {
    if (transizioneInCorso === transition) transizioneInCorso = null;
  });
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // senza zone.js: l'interfaccia si aggiorna dai signal (stato delle pagine) e dagli eventi del template
    provideZonelessChangeDetection(),
    provideRouter(
      routes,
      // indirizzi #/percorso; l'URL cambia subito
      withHashLocation(),
      withRouterConfig({ urlUpdateStrategy: 'eager' }),
      // pagine in file separati: dopo l'avvio si scaricano tutte in background, poi la navigazione e' immediata
      withPreloading(PreloadAllModules),
      // cambio di pagina con le View Transitions del browser (dissolvenza, styles/movimento.scss); nessuna animazione
      // per chi ha chiesto al sistema di ridurre il movimento
      withViewTransitions({ skipInitialTransition: true, onViewTransitionCreated: saltaSeMovimentoRidotto }),
      // nuova pagina dall'inizio; con indietro/"Chiudi" il browser torna dov'era (gli elenchi, che ricaricano
      // i risultati, ripristinano la posizione da soli: ElencoBase)
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
    ),
    { provide: RouteReuseStrategy, useClass: RicreaPaginaStrategy },
    provideHttpClient(withInterceptors([authTokenInterceptor, authModuleInterceptor, appErrorInterceptor])),
    provideTranslateService({
      loader: provideTranslateHttpLoader({ prefix: 'i18n/', suffix: '.json' }),
      fallbackLang: 'it',
      lang: 'it',
    }),
    provideAppInitializer(() => inject(LinguaService).avvia()),
    // numera le voci della cronologia fin dalla prima pagina (conferma uscendo con modifiche non salvate)
    provideAppInitializer(() => void inject(ModificheService)),
    // titolo di ogni pagina e annuncio del cambio di pagina ai lettori di schermo
    provideAppInitializer(() => void inject(TitoloPaginaService)),
    // Ctrl+S salva, "/" porta alla ricerca
    provideAppInitializer(() => void inject(ScorciatoieService)),
    // Finestre (Dialog di Angular CDK) con l'aspetto della modale di Bootstrap Italia: sfondo scuro, pannello centrato
    {
      provide: DEFAULT_DIALOG_CONFIG,
      useValue: { hasBackdrop: true, backdropClass: 'finestra-sfondo', panelClass: 'finestra-pannello', restoreFocus: true, autoFocus: 'first-tabbable' },
    },
    // Con la densita' ridotta (-3) l'aspetto 'fill' nasconde le etichette: si usa 'outline'.
  ],
};
