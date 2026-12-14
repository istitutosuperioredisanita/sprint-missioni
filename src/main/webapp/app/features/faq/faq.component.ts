import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { TranslatePipe } from "@ngx-translate/core";
import { catchError, map, of } from "rxjs";

import { Faq, FaqService } from "./faq.service";
import { IconaComponent } from "../../shared/icona/icona.component";
import { CaricamentoComponent } from '../../shared/caricamento/caricamento.component';

type FaqState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; faq: Faq[] };

export interface FaqGroup {
  tipo: string;
  items: Faq[];
}

/** Pezzo di testo da mostrare, evidenziato se corrisponde alla ricerca. */
export interface Segmento {
  testo: string;
  trovato: boolean;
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
    MatFormFieldModule,
    MatInputModule,
    CaricamentoComponent,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: "./faq.component.html",
  styleUrl: "./faq.component.scss",
})
export class FaqComponent {
  private readonly faqService = inject(FaqService);

  private readonly state = toSignal(
    this.faqService.getFaq().pipe(
      map((faq): FaqState => ({ status: "ready", faq: faq ?? [] })),
      catchError(() => of<FaqState>({ status: "error" })),
    ),
    { initialValue: { status: "loading" } as FaqState },
  );

  /** Testo cercato e categoria scelta (null = tutte). */
  readonly ricerca = signal("");
  readonly categoria = signal<string | null>(null);

  readonly loading = computed(() => this.state().status === "loading");
  readonly failed = computed(() => this.state().status === "error");

  private readonly tutte = computed(() => {
    const state = this.state();
    return state.status === "ready" ? state.faq : [];
  });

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
export function normalizza(testo: string): string {
  return testo.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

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

/**
 * Divide il testo nei pezzi che corrispondono alle parole cercate e in quelli che non corrispondono.
 * Il confronto ignora maiuscole e accenti; i pezzi restano quelli del testo originale (niente HTML).
 */
export function segmenti(testo: string, parole: string[]): Segmento[] {
  if (!testo || parole.length === 0) return [{ testo, trovato: false }];
  // la normalizzazione toglie solo i segni diacritici: si lavora carattere per carattere
  const caratteri = [...testo];
  const normalizzati = caratteri.map((c) => normalizza(c));
  const piatto = normalizzati.join("");
  // da posizione nel testo normalizzato a indice del carattere originale
  const origine: number[] = [];
  normalizzati.forEach((n, i) => {
    origine.push(...new Array<number>(n.length).fill(i));
  });
  const segnati = new Array<boolean>(caratteri.length).fill(false);
  for (const parola of parole) {
    let da = piatto.indexOf(parola);
    while (da >= 0) {
      for (let k = da; k < da + parola.length; k++) segnati[origine[k]] = true;
      da = piatto.indexOf(parola, da + parola.length);
    }
  }
  const risultato: Segmento[] = [];
  caratteri.forEach((c, i) => {
    const ultimo = risultato[risultato.length - 1];
    if (ultimo && ultimo.trovato === segnati[i]) ultimo.testo += c;
    else risultato.push({ testo: c, trovato: segnati[i] });
  });
  return risultato;
}
