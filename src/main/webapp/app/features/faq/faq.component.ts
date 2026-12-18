import {
  ChangeDetectionStrategy,
  Component,
  computed,
  linkedSignal,
  signal,
} from "@angular/core";
import { httpResource } from "@angular/common/http";
import { TranslatePipe } from "@ngx-translate/core";

import { normalizza, Segmento, segmenti } from "../../core/formato/formato";

export { normalizza, segmenti, type Segmento };
import { IconaComponent } from "../../shared/icona/icona.component";
import { ErroreCaricamentoComponent } from '../../shared/errore-caricamento/errore-caricamento.component';
import { ScheletroComponent } from '../../shared/scheletro/scheletro.component';
import { CAMPI } from '../../shared/campo';

/** Voce delle FAQ come la restituisce il backend (api/rest/config/faq, letta con httpResource in FaqComponent). */
export interface Faq {
  tipo?: string;
  anomalia?: string;
  risposta?: string;
}

export interface FaqGroup {
  tipo: string;
  items: Faq[];
}

/**
 * Pagina FAQ (rotta '#/faq'). Le domande (api/rest/config/faq) sono raggruppate per categoria;
 * si possono cercare nel testo (senza badare a maiuscole e accenti), filtrare per categoria,
 * aprire o chiudere tutte insieme. Le parole cercate sono evidenziate. Il contenuto viene dal manuale
 * "Linee guida gestione missioni ISS" (categorie = capitoli, con la sezione citata in ogni risposta).
 */
@Component({
  selector: "app-faq",
  imports: [
    IconaComponent,
    ...CAMPI,
    ErroreCaricamentoComponent,
    ScheletroComponent,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: "./faq.component.html",
  styleUrl: "./faq.component.scss",
})
export class FaqComponent {
  /** FAQ dal backend con httpResource: caricamento, errore e "Riprova" (reload) senza codice di gestione. */
  protected readonly faq = httpResource<Faq[]>(() => "api/rest/config/faq", { defaultValue: [] });

  /** Testo cercato e categoria scelta (null = tutte). */
  readonly ricerca = signal("");
  readonly categoria = signal<string | null>(null);

  readonly loading = computed(() => this.faq.isLoading());
  readonly failed = computed(() => !!this.faq.error());

  private readonly tutte = computed(() => (this.faq.hasValue() ? (this.faq.value() ?? []) : []));

  /** Categorie con il numero di domande, nell'ordine in cui compaiono. */
  readonly categorie = computed(() =>
    raggruppa(this.tutte()).map((g) => ({
      tipo: g.tipo,
      numero: g.items.length,
    })),
  );
  readonly totale = computed(() => this.tutte().length);

  readonly parole = computed(() => paroleDi(this.ricerca()));

  readonly groups = computed(() => {
    const parole = this.parole();
    const categoria = this.categoria();
    const filtrate = this.tutte().filter(
      (f) =>
        (categoria === null || (f.tipo?.trim() || "") === categoria) &&
        corrisponde(f, parole),
    );
    return raggruppa(filtrate);
  });

  readonly trovate = computed(() =>
    this.groups().reduce((n, g) => n + g.items.length, 0),
  );
  readonly filtroAttivo = computed(
    () => this.parole().length > 0 || this.categoria() !== null,
  );

  scegliCategoria(tipo: string | null): void {
    this.categoria.set(this.categoria() === tipo ? null : tipo);
  }

  azzera(): void {
    this.ricerca.set("");
    this.categoria.set(null);
  }

  /**
   * Domande aperte (accordion di Bootstrap Italia). Con una ricerca o una categoria che trova al massimo 3 domande le
   * risposte sono aperte; ogni domanda si apre e chiude da sola, e "Apri/Chiudi tutte" vale per tutte. Quando cambia
   * l'apertura predefinita le scelte fatte sulle singole domande si azzerano.
   */
  private readonly aperture = linkedSignal({
    source: () => this.filtroAttivo() && this.trovate() <= 3,
    computation: (predefinita): { predefinita: boolean; singole: Record<string, boolean> } => ({ predefinita, singole: {} }),
  });

  aperta(chiave: string): boolean {
    const a = this.aperture();
    return a.singole[chiave] ?? a.predefinita;
  }

  alterna(chiave: string): void {
    const aperta = this.aperta(chiave);
    this.aperture.update((a) => ({ ...a, singole: { ...a.singole, [chiave]: !aperta } }));
  }

  /** Identificativo per id e aria-controls (categoria e posizione, senza spazi). */
  idChiave(chiave: string): string {
    return normalizza(chiave).replace(/[^a-z0-9]+/g, "-");
  }

  apriTutte(): void {
    this.aperture.set({ predefinita: true, singole: {} });
  }

  chiudiTutte(): void {
    this.aperture.set({ predefinita: false, singole: {} });
  }

  evidenzia(testo: string | undefined): Segmento[] {
    return segmenti(testo ?? "", this.parole());
  }

  /** Risposta senza la riga finale di riferimento al manuale, e la sezione citata. */
  risposta(q: Faq): RispostaFaq {
    return separaRiferimento(q.risposta ?? "");
  }
}

export interface RispostaFaq {
  testo: string;
  sezione: string | null;
}

/**
 * Le FAQ sono ricavate dal manuale "Linee guida gestione missioni ISS": ogni risposta termina con la riga
 * "Linee guida § 3.2", che la pagina mostra come riferimento alla sezione del manuale.
 */
export function separaRiferimento(risposta: string): RispostaFaq {
  const m = /\s*Linee guida\s*§\s*([\d.]+)\s*$/.exec(risposta);
  return m
    ? { testo: risposta.slice(0, m.index), sezione: m[1] }
    : { testo: risposta, sezione: null };
}

/** Minuscolo e senza accenti, per confrontare "perche" con "Perché". */

function paroleDi(ricerca: string): string[] {
  return normalizza(ricerca).split(/\s+/).filter(Boolean);
}

/** Tutte le parole cercate compaiono nella categoria, nella domanda o nella risposta. */
export function corrisponde(f: Faq, parole: string[]): boolean {
  if (parole.length === 0) return true;
  const testo = normalizza(
    [f.tipo, f.anomalia, f.risposta].filter(Boolean).join(" "),
  );
  return parole.every((p) => testo.includes(p));
}

export function raggruppa(faq: Faq[]): FaqGroup[] {
  const groups = new Map<string, Faq[]>();
  for (const item of faq) {
    const tipo = item.tipo?.trim() || "";
    groups.set(tipo, [...(groups.get(tipo) ?? []), item]);
  }
  return [...groups.entries()].map(([tipo, items]) => ({ tipo, items }));
}

