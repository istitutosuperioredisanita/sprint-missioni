import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { DEFAULT_DIALOG_CONFIG } from '@angular/cdk/dialog';
import { PreloadAllModules, RouteReuseStrategy, provideRouter, withHashLocation, withPreloading, withRouterConfig } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';

import { routes } from './app.routes';
import { authModuleInterceptor } from './core/auth/auth-module.interceptor';
import { authTokenInterceptor } from './core/auth/auth-token.interceptor';
import { appErrorInterceptor } from './core/http/app-error.interceptor';
import { LinguaService } from './core/i18n/lingua.service';
import { ModificheService } from './core/routing/modifiche-non-salvate';
import { RicreaPaginaStrategy } from './core/routing/rotte';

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
    // Finestre (Dialog di Angular CDK) con l'aspetto della modale di Bootstrap Italia: sfondo scuro, pannello centrato
    {
      provide: DEFAULT_DIALOG_CONFIG,
      useValue: { hasBackdrop: true, backdropClass: 'finestra-sfondo', panelClass: 'finestra-pannello', restoreFocus: true, autoFocus: 'first-tabbable' },
    },
    // Con la densita' ridotta (-3) l'aspetto 'fill' nasconde le etichette: si usa 'outline'.
  ],
};
