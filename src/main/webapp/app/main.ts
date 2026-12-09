import { bootstrapApplication } from '@angular/platform-browser';

import { AppComponent } from './app.component';
import { appConfig } from './app.config';
import { esponiServizi } from './core/debug/servizi-globali';

bootstrapApplication(AppComponent, appConfig)
  .then((app) => esponiServizi(app.injector))
  .catch((err: unknown) => console.error(err));
