import { Injectable, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

import { LANGUAGES } from '../costanti/costanti';

/** Cookie con la lingua scelta (lo stesso usato prima da angular-translate). */
const COOKIE_LINGUA = 'NG_TRANSLATE_LANG_KEY';
/** Lingua predefinita (preferredLanguage di angular-translate). */
const LINGUA_PREDEFINITA = 'it';

/**
 * Lingua dell'interfaccia: la scelta resta
 * nel cookie NG_TRANSLATE_LANG_KEY e i testi si leggono da i18n/<lingua>.json con ngx-translate.
 */
@Injectable({ providedIn: 'root' })
export class LinguaService {
  private readonly translate = inject(TranslateService);

  /** Lingua salvata nel cookie, altrimenti l'italiano. */
  avvia(): void {
    const salvata = leggiCookie(COOKIE_LINGUA);
    const lingua = salvata && salvata in LANGUAGES ? salvata : LINGUA_PREDEFINITA;
    this.translate.use(lingua);
    linguaPagina(lingua);
  }

  lingue(): Record<string, string> {
    return LANGUAGES;
  }

  usa(chiave: string): void {
    this.translate.use(chiave);
    linguaPagina(chiave);
    document.cookie = `${COOKIE_LINGUA}=${encodeURIComponent(chiave)}; path=/; samesite=lax`;
  }

  /** Osserva la lingua in uso: il listener parte subito e a ogni cambio. */
  osserva(listener: (lingua: string | undefined) => void): () => void {
    listener(this.translate.getCurrentLang() ?? undefined);
    const sub = this.translate.onLangChange.subscribe((evento) => listener(evento.lang));
    return () => sub.unsubscribe();
  }
}

/** Attributo lang della pagina: lettori di schermo e sillabazione seguono la lingua scelta. */
function linguaPagina(lingua: string): void {
  document.documentElement.lang = lingua;
}

function leggiCookie(nome: string): string | null {
  const voce = document.cookie.split('; ').find((c) => c.startsWith(nome + '='));
  if (!voce) {
    return null;
  }
  try {
    return decodeURIComponent(voce.slice(nome.length + 1));
  } catch {
    return null;
  }
}
