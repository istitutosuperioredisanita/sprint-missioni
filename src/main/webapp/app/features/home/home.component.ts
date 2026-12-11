import { NgTemplateOutlet } from '@angular/common';
import { StatoChipComponent } from '../../shared/stato-documento/stato-chip.component';
import { DocumentoConStato, iconaFlussoTesto, statoRespinto, tonoFlussoTesto } from '../../shared/stato-documento/stato-documento';
import { StatoElencoService } from '../../core/elenchi/stato-elenco.service';
import { DataItPipe } from '../../core/date/date-utils.service';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable } from 'rxjs';

import { DateService } from '../../core/date/date-utils.service';
import { AccountUtente, UnitaOrganizzativa } from '../../core/modelli/modelli';
import { ProxyService } from '../../core/proxy/proxy.service';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import {
  ColonnaHome,
  Flags,
  flagAnnullamentiOrdini,
  flagAnnullamentiRimborsi,
  flagOrdini,
  flagRimborsi,
  Fonte,
  SEZIONI,
  SezioneHome,
} from './home-sezioni';
import { AnnullamentoHome, dataRelease, HomeService } from './home.service';

/** Riquadro pronto per il template: sezione con le righe gia' filtrate e le colonne visibili. */
interface RiquadroHome {
  sezione: SezioneHome;
  righe: AnnullamentoHome[];
  colonne: ColonnaHome[];
  idColonne: string[];
}

/**
 * Pagina principale (rotta '#/'):
 * messaggio dell'amministratore, data dell'ultima release, scelta della UO per gli utenti che
 * operano per conto di altre UO e i riquadri dei flussi (respinti, da confermare, da approvare, ...)
 * calcolati da statoFlussoRitornoHome sui quattro elenchi listToValidate.
 */
@Component({
  selector: 'app-home',
  imports: [MatIconModule, StatoChipComponent,
    DataItPipe,
    NgTemplateOutlet,
    MatButtonModule,
    MatFormFieldModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
    MatTooltipModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.component.html',
  styleUrl: './home.scss',
})
export class HomeComponent implements OnInit {
  /** Valore di colonna come testo (vuoto se manca), per i chip di stato. */
  protected comeTesto(valore: unknown): string {
    return valore === null || valore === undefined ? '' : String(valore);
  }

  private readonly service = inject(HomeService);
  protected readonly tonoFlussoTesto = tonoFlussoTesto;
  protected readonly iconaFlussoTesto = iconaFlussoTesto;
  /** Stato del respingimento della riga (es. "Respinto da Uo Spesa"), null se non e' respinta. */
  protected statoRespinto(row: unknown): string | null {
    return statoRespinto(row as DocumentoConStato);
  }
  private readonly session = inject(SessioneAppService);
  private readonly proxy = inject(ProxyService);
  private readonly dates = inject(DateService);
  private readonly statoElenco = inject(StatoElencoService);

  readonly account = signal<AccountUtente | undefined>(undefined);
  readonly message = signal<string | null>(null);
  readonly dataRelease = signal<string | undefined>(undefined);

  /** Utente che opera per conto di altre UO (account.uoForUsersSpecial). */
  readonly userSpecial = signal(false);
  readonly uoForUsersSpecial = signal<UnitaOrganizzativa[]>([]);
  readonly uoWorkForSpecialUser = signal<string | null>(null);

  /** Risultati dei quattro elenchi (null finche' la chiamata non risponde). */
  private readonly liste = signal<Record<Fonte, AnnullamentoHome[] | null>>({
    annullamentiOrdini: null,
    ordini: null,
    rimborsi: null,
    annullamentiRimborsi: null,
  });
  private readonly flags = signal<Flags>({});
  /** endSearchCmis*: una ricerca per elenco, terminata con successo o con errore. */
  private readonly finite = signal<Record<Fonte, boolean>>({
    annullamentiOrdini: false,
    ordini: false,
    rimborsi: false,
    annullamentiRimborsi: false,
  });

  readonly ricercaFinita = computed(() => Object.values(this.finite()).every(Boolean));
  readonly ricercheFinite = computed(() => Object.values(this.finite()).filter(Boolean).length);

  /** Avanzamento delle ricerche, in percentuale, per la barra. */
  readonly avanzamento = computed(() => (this.ricercheFinite() / 4) * 100);

  /** I riquadri compaiono tutti insieme a ricerche finite: niente elenco a meta' mentre si carica. */
  readonly riquadri = computed<RiquadroHome[]>(() => {
    if (!this.ricercaFinita()) return [];
    const flags = this.flags();
    const liste = this.liste();
    const special = this.userSpecial();
    return SEZIONI.filter((s) => flags[s.flag]).map((sezione) => {
      const tutte = liste[sezione.fonte] ?? [];
      const righe = sezione.filtro ? tutte.filter((r) => r.statoFlussoRitornoHome === sezione.filtro) : tutte;
      const colonne = sezione.colonne.filter((c) => special || !c.soloSpeciale);
      return { sezione, righe, colonne, idColonne: colonne.map((c) => c.id) };
    });
  });

  readonly daFare = computed(() => this.riquadri().filter((r) => r.sezione.azione));
  readonly informativi = computed(() => this.riquadri().filter((r) => !r.sezione.azione));
  readonly totaleDaFare = computed(() => this.daFare().reduce((n, r) => n + r.righe.length, 0));
  /** Nessun flusso da mostrare: tutto regolare (main.subtitle_ok). */
  readonly flussiRegolari = computed(() => this.ricercaFinita() && this.riquadri().length === 0);

  readonly uoSelezionata = computed(() => this.uoForUsersSpecial().find((u) => u.cd_unita_organizzativa === this.uoWorkForSpecialUser()));

  ngOnInit(): void {
    // dalla home i documenti non arrivano da un elenco: "Chiudi" torna alla home
    this.statoElenco.dimenticaOrigine();
    const account = this.session.account();
    if (!account || !account.login) {
      location.hash = '#/login';
      return;
    }
    this.account.set(account);
    this.service.messaggio().subscribe((m) => m && this.message.set(m));
    this.service.releaseNotes().subscribe((note) => this.dataRelease.set(dataRelease(note)));

    const uoForUsersSpecial = account.uoForUsersSpecial;
    if (uoForUsersSpecial) {
      this.userSpecial.set(true);
      this.dates.today().then((today) => {
        if (!today) return;
        this.proxy.getUos(today.getFullYear(), null, this.proxy.buildUoRichiedenteSiglaFromUoSiper(account)).then((result) => {
          if (result && result.data) {
            const sigle = uoForUsersSpecial.map((u) => this.proxy.buildUoSiglaFromUoSiper(u.codice_uo));
            const uos: UnitaOrganizzativa[] = [];
            for (const uo of result.data.elements as UnitaOrganizzativa[]) {
              for (const sigla of sigle) if (uo.cd_unita_organizzativa === sigla) uos.push(uo);
            }
            this.uoForUsersSpecial.set(uos);
            if (uos.length === 1) {
              this.uoWorkForSpecialUser.set(uos[0].cd_unita_organizzativa);
              this.selectUo(uos[0].cd_unita_organizzativa);
            } else {
              this.recuperoMissioni(null);
            }
          } else {
            this.userSpecial.set(false);
            this.recuperoMissioni(null);
          }
        },
        );
      });
    } else {
      this.userSpecial.set(false);
      this.recuperoMissioni(null);
    }
  }

  /** Scelta della UO: ricarica i flussi della UO. */
  selectUo(uo: string | null): void {
    this.uoWorkForSpecialUser.set(uo);
    if (uo) this.recuperoMissioni(uo);
  }

  apri(riquadro: RiquadroHome, riga: AnnullamentoHome): void {
    location.hash = '#' + riquadro.sezione.apri(riga);
  }

  vaiA(id: string): void {
    document.getElementById('riquadro-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  private recuperoMissioni(uo: string | null): void {
    this.finite.set({ annullamentiOrdini: false, ordini: false, rimborsi: false, annullamentiRimborsi: false });
    this.carica('annullamentiOrdini', this.service.annullamentiOrdiniDaValidare(uo), flagAnnullamentiOrdini);
    this.carica('ordini', this.service.ordiniDaValidare(uo), flagOrdini);
    this.carica('rimborsi', this.service.rimborsiDaValidare(uo), flagRimborsi);
    this.carica('annullamentiRimborsi', this.service.annullamentiRimborsiDaValidare(uo), flagAnnullamentiRimborsi);
  }

  private carica(fonte: Fonte, chiamata: Observable<AnnullamentoHome[] | null>, flags: (l: AnnullamentoHome[] | null) => Flags): void {
    chiamata.subscribe({
      next: (lista) => {
        this.liste.update((l) => ({ ...l, [fonte]: lista }));
        this.flags.update((f) => ({ ...f, ...flags(lista) }));
        this.fine(fonte);
      },
      error: () => this.fine(fonte),
    });
  }

  private fine(fonte: Fonte): void {
    this.finite.update((f) => ({ ...f, [fonte]: true }));
  }
}
