import { tornaIndietro } from '../../core/elenchi/stato-elenco.service';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslatePipe } from '@ngx-translate/core';
import { marked } from 'marked';
import { catchError, map, of } from 'rxjs';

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
  imports: [MatButtonModule, MatProgressSpinnerModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="release mat-typography">
      @switch (state().status) {
        @case ('loading') {
          <div class="release__state"><mat-spinner diameter="32" /></div>
        }
        @case ('error') {
          <p class="release__state release__state--error">{{ 'release.errore' | translate }}</p>
        }
        @default {
          <article class="release__content" [innerHTML]="html()"></article>
        }
      }
      <div>
        <button mat-stroked-button type="button" (click)="close()">{{ 'global.button.close' | translate }}</button>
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
      color: var(--mat-sys-error, #ba1a1a);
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
