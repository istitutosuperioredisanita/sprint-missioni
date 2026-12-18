import { tornaIndietro } from '../../core/elenchi/stato-elenco.service';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { marked } from 'marked';
import { ErroreCaricamentoComponent } from '../../shared/errore-caricamento/errore-caricamento.component';
import { ScheletroComponent } from '../../shared/scheletro/scheletro.component';

/** Markdown in HTML con marked. */
export function markdownInHtml(testo: string): string {
  return testo ? (marked.parse(testo, { async: false }) as string) : '';
}


/**
 * Note di rilascio (rotta '#/release'), scritte in markdown nel file di configurazione.
 * L'HTML prodotto passa per la
 * sanitizzazione di Angular ([innerHTML]).
 */
@Component({
  selector: 'app-release-notes',
  imports: [ErroreCaricamentoComponent, ScheletroComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="release">
      <h2 class="release__titolo">{{ 'release.title' | translate }}</h2>
      @if (note.isLoading()) {
        <app-scheletro tipo="sezioni" [righe]="1" data-testid="release-in-caricamento" />
      } @else if (note.error()) {
        <app-errore-caricamento [testo]="'release.errore' | translate" (riprova)="note.reload()" />
      } @else {
        <article class="release__content" [innerHTML]="html()" animate.enter="entra-dissolvenza"></article>
      }
      <div>
        <button class="btn btn-outline-primary btn-xs" type="button" (click)="close()">{{ 'global.button.close' | translate }}</button>
      </div>
    </section>
  `,
  styleUrl: './release-notes.component.scss',
})
export class ReleaseNotesComponent {
  /** Note di rilascio (markdown) con httpResource: caricamento, errore e "Riprova" senza codice di gestione. */
  protected readonly note = httpResource.text(() => 'api/rest/config/releaseNotes');
  readonly html = computed(() => (this.note.hasValue() ? markdownInHtml(this.note.value()) : ''));
  close(): void {
    tornaIndietro();
  }
}
