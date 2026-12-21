import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { marked } from 'marked';

import { IconaComponent } from '../../shared/icona/icona.component';
import { AssistenteService, AzioneAssistente, MAX_CARATTERI_DOMANDA, percorsoAzione } from './assistente.service';

/** Risposta dell'assistente (Markdown) in HTML; Angular la ripulisce comunque con [innerHTML]. */
export function markdownAssistente(testo: string): string {
  return testo ? (marked.parse(testo, { async: false, gfm: true, breaks: true }) as string) : '';
}

/** Domande frequenti mostrate nella conversazione vuota, per gruppo (chiavi di traduzione). */
const ESEMPI: { gruppo: string; domande: string[] }[] = [
  { gruppo: 'documenti', domande: ['stato-ordini', 'stato-rimborsi', 'nuovo-ordine'] },
  { gruppo: 'ordine', domande: ['anticipo', 'taxi', 'auto-propria', 'noleggio'] },
  { gruppo: 'rimborso', domande: ['quando-rimborso', 'giustificativi', 'rimborso-firma'] },
  { gruppo: 'altro', domande: ['annulla-ordine', 'chi-firma', 'stati'] },
];

/**
 * Assistente (senza AI, gratuito): pulsante in basso a destra e pannello della conversazione.
 * Le risposte possono portare pulsanti: aprire una pagina o un nuovo ordine gia' compilato, che l'utente
 * controlla e salva da se'. L'assistente non salva e non invia nulla.
 */
@Component({
  selector: 'app-assistente',
  imports: [IconaComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './assistente.component.html',
  styleUrl: './assistente.component.scss',
  // il pannello si chiude cliccando fuori, come un menu: non resta aperto sopra la pagina
  host: { '(document:pointerdown)': 'cliccaFuori($event)' },
})
export class AssistenteComponent {
  protected readonly assistente = inject(AssistenteService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly aperto = signal(false);
  protected readonly testo = signal('');
  protected readonly esempi = ESEMPI;
  protected readonly maxCaratteri = MAX_CARATTERI_DOMANDA;
  protected readonly html = markdownAssistente;

  private readonly elenco = viewChild<ElementRef<HTMLElement>>('elenco');
  private readonly campo = viewChild<ElementRef<HTMLTextAreaElement>>('campo');
  private readonly pulsante = viewChild<ElementRef<HTMLButtonElement>>('pulsante');

  constructor() {
    this.assistente.verifica();
    // a ogni nuovo messaggio la conversazione scorre in fondo
    afterRenderEffect(() => {
      const vuota = !this.assistente.messaggi().length;
      this.assistente.inAttesa();
      const el = this.elenco()?.nativeElement;
      // la conversazione vuota parte dall'inizio (benvenuto e domande frequenti)
      if (el) el.scrollTop = vuota ? 0 : el.scrollHeight;
    });
  }

  apri(): void {
    this.aperto.set(true);
    setTimeout(() => this.campo()?.nativeElement.focus());
  }

  chiudi(): void {
    this.aperto.set(false);
    setTimeout(() => this.pulsante()?.nativeElement.focus());
  }

  cliccaFuori(evento: PointerEvent): void {
    if (this.aperto() && !this.host.nativeElement.contains(evento.target as Node)) this.aperto.set(false);
  }

  invia(evento?: Event): void {
    evento?.preventDefault();
    const testo = this.testo();
    if (!testo.trim() || this.assistente.inAttesa()) return;
    this.testo.set('');
    void this.assistente.invia(testo);
  }

  /** Invio manda la domanda, Maiusc+Invio va a capo. */
  tasto(evento: KeyboardEvent): void {
    if (evento.key === 'Enter' && !evento.shiftKey && !evento.isComposing) this.invia(evento);
  }

  esempio(testo: string): void {
    this.testo.set(testo);
    this.invia();
  }

  esegui(azione: AzioneAssistente): void {
    // la pagina aperta resta libera: il pannello si chiude (la conversazione resta)
    this.aperto.set(false);
    if (azione.tipo === 'proposta-ordine' && azione.dati) {
      this.assistente.proponiOrdine(azione.dati);
      // gia' sul nuovo ordine: si passa da una pagina vuota, cosi' la pagina si ricrea con la proposta
      if (this.router.url === '/ordine-missione') {
        void this.router.navigateByUrl('/', { skipLocationChange: true }).then(() => this.router.navigateByUrl('/ordine-missione'));
      } else {
        void this.router.navigateByUrl('/ordine-missione');
      }
      return;
    }
    const percorso = percorsoAzione(azione);
    if (percorso) void this.router.navigateByUrl(percorso);
  }
}
