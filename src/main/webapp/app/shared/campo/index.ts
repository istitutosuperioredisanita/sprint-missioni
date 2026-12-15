import { CampoComponent, CampoDirective } from './campo.component';
import { DataComponent } from './data.component';
import { OpzioneDirective, SceltaDirective } from './scelta.directive';
import { AperturaSuggerimentiDirective, SuggerimentiComponent, SuggerimentoDirective } from './suggerimenti.component';

export * from './campo.component';
export * from './data.component';
export * from './scelta.directive';
export * from './suggerimenti.component';

/** Tutto il necessario per i moduli di Bootstrap Italia: campi, select, date e suggerimenti. */
export const CAMPI = [
  CampoComponent,
  CampoDirective,
  DataComponent,
  SceltaDirective,
  OpzioneDirective,
  SuggerimentiComponent,
  SuggerimentoDirective,
  AperturaSuggerimentiDirective,
] as const;
