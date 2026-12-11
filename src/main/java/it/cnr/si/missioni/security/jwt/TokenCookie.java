package it.cnr.si.missioni.security.jwt;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseCookie;
import org.springframework.util.StringUtils;

import java.time.Duration;

/**
 * Cookie con il token JWT dell'accesso con utente e password.
 *
 * <ul>
 *   <li>HttpOnly: JavaScript non lo legge, quindi uno script iniettato (XSS) non puo' rubare il token;</li>
 *   <li>SameSite=Strict: il browser non lo manda con le richieste partite da altri siti (CSRF);</li>
 *   <li>Secure quando l'applicazione e' servita in HTTPS (anche dietro un proxy con X-Forwarded-Proto).</li>
 * </ul>
 * Il browser lo manda da solo a ogni richiesta verso l'applicazione, anche nelle schede nuove aperte dai link
 * delle email e nei link di stampa e download: il token non serve piu' nella URL.
 */
public final class TokenCookie {

    public static final String NOME = "missioni_token";

    private TokenCookie() {
    }

    /** Cookie con il token, valido quanto il token. */
    public static ResponseCookie crea(HttpServletRequest request, String jwt, Duration durata) {
        return base(request, jwt).maxAge(durata).build();
    }

    /** Cookie vuoto e gia' scaduto: il browser cancella quello del login. */
    public static ResponseCookie cancella(HttpServletRequest request) {
        return base(request, "").maxAge(Duration.ZERO).build();
    }

    /** Token letto dal cookie, oppure null. */
    public static String leggi(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        for (Cookie cookie : cookies) {
            if (NOME.equals(cookie.getName()) && StringUtils.hasText(cookie.getValue())) {
                return cookie.getValue();
            }
        }
        return null;
    }

    private static ResponseCookie.ResponseCookieBuilder base(HttpServletRequest request, String valore) {
        String percorso = StringUtils.hasText(request.getContextPath()) ? request.getContextPath() : "/";
        return ResponseCookie.from(NOME, valore)
                .httpOnly(true)
                .secure(isHttps(request))
                .sameSite("Strict")
                .path(percorso);
    }

    private static boolean isHttps(HttpServletRequest request) {
        return request.isSecure() || "https".equalsIgnoreCase(request.getHeader("X-Forwarded-Proto"));
    }
}
