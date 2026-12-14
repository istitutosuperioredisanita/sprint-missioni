import { tornaIndietro } from '../../core/elenchi/stato-elenco.service';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { marked } from 'marked';
import { catchError, map, of } from 'rxjs';
import { CaricamentoComponent } from '../../shared/caricamento/caricamento.component';

/** Markdown in HTML con marked. */
export function markdownInHtml(testo: string): string {
  return testo ? (marked.parse(testo, { async: false }) as string) : '';
}

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; html: string };

/**
 * Note di rilascio (rotta '#/release'), scritte in markdown nel file di configurazione.
 * L'HTML prodotto passa per la
 * sanitizzazione di Angular ([innerHTML]).
 */
@Component({
  selector: 'app-release-notes',
  imports: [CaricamentoComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="release mat-typography">
      @switch (state().status) {
        @case ('loading') {
          <div class="release__state"><app-caricamento /></div>
        }
        @case ('error') {
          <p class="release__state release__state--error">{{ 'release.errore' | translate }}</p>
        }
        @default {
          <article class="release__content" [innerHTML]="html()"></article>
        }
      }
      <div>
        <button class="btn btn-outline-primary btn-xs" type="button" (click)="close()">{{ 'global.button.close' | translate }}</button>
      </div>
    </section>
  `,
  styles: `
    .release {
      display: grid;
      gap: 16px;
      text-align: left;
    }
    .release__state {
      display: flex;
      justify-content: center;
      padding: 24px 0;
    }
    .release__state--error {
      color: var(--mat-sys-error, #cc334d);
    }
  `,
})
export class ReleaseNotesComponent {
  private readonly state$ = inject(HttpClient)
    .get('api/rest/config/releaseNotes', { responseType: 'text' })
    .pipe(
      map((text): State => ({ status: 'ready', html: markdownInHtml(text) })),
      catchError(() => of<State>({ status: 'error' })),
    );

  readonly state = toSignal(this.state$, { initialValue: { status: 'loading' } as State });
  readonly html = computed(() => {
    const s = this.state();
    return s.status === 'ready' ? s.html : '';
  });

  close(): void {
    tornaIndietro();
  }
}
