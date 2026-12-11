package it.cnr.si.missioni.security.jwt;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Locale;
import java.util.Set;

public class JWTFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(JWTFilter.class);

    public static final String AUTHORIZATION_HEADER = "Authorization";

    private final TokenProvider tokenProvider;

    public JWTFilter(TokenProvider tokenProvider) {
        this.tokenProvider = tokenProvider;
    }

    /**
     * Intestazione che le chiamate dell'applicazione aggiungono sempre (interceptor del frontend). Un altro sito non
     * puo' impostarla senza il consenso CORS del server: per le richieste che modificano dati, il cookie vale solo
     * insieme a questa intestazione (protezione CSRF in aggiunta a SameSite=Strict, che non copre i sottodomini).
     */
    public static final String RICHIESTA_APPLICAZIONE = "X-Requested-With";

    private static final Set<String> METODI_SICURI = Set.of("GET", "HEAD", "OPTIONS", "TRACE");

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain)
            throws ServletException, IOException {

        String jwt = resolveToken(request);

        if (StringUtils.hasText(jwt) && tokenProvider.validateToken(jwt)) {
            Authentication authentication = tokenProvider.getAuthentication(jwt);
            SecurityContextHolder.getContext().setAuthentication(authentication);
        }

        filterChain.doFilter(request, response);
    }

    private String resolveToken(HttpServletRequest request) {
        // 1. intestazione Authorization (client delle API)
        String bearerToken = request.getHeader(AUTHORIZATION_HEADER);
        if (StringUtils.hasText(bearerToken) && bearerToken.startsWith("Bearer ")) {
            return bearerToken.substring(7);
        }
        // 2. cookie HttpOnly del login del frontend; per i metodi che modificano dati serve anche l'intestazione
        //    dell'applicazione, altrimenti la richiesta prosegue senza utente (e le API protette rispondono 401)
        String daCookie = TokenCookie.leggi(request);
        if (StringUtils.hasText(daCookie)) {
            boolean sicuro = METODI_SICURI.contains(request.getMethod().toUpperCase(Locale.ROOT));
            return sicuro || StringUtils.hasText(request.getHeader(RICHIESTA_APPLICAZIONE)) ? daCookie : null;
        }
        // 3. parametro "token" nella URL: solo per compatibilita' con client esterni, il frontend non lo usa piu'
        String tokenParam = request.getParameter("token");
        if (StringUtils.hasText(tokenParam)) {
            segnalaTokenNellUrl(request);
            return tokenParam;
        }
        return null;
    }

    /**
     * Un token nell'URL finisce nei log di Apache/Tomcat e nella cronologia del browser. Il frontend attuale non lo manda
     * piu': se questo avviso compare, il chiamante e' un client esterno (o una pagina del vecchio frontend rimasta aperta).
     * Si registrano metodo, percorso (senza query, quindi senza il token), indirizzo, User-Agent e Referer. Con questi dati
     * si decide se togliere il ripiego. Il valore del token non viene mai scritto.
     */
    private static void segnalaTokenNellUrl(HttpServletRequest request) {
        if (!log.isWarnEnabled()) {
            return;
        }
        String inoltrato = request.getHeader("X-Forwarded-For");
        String indirizzo = StringUtils.hasText(inoltrato) ? inoltrato : request.getRemoteAddr();
        log.warn("Token nel parametro ?token= (da eliminare): {} {} da={} user-agent=\"{}\" referer={}",
                pulisci(request.getMethod()), pulisci(request.getRequestURI()), pulisci(indirizzo),
                pulisci(request.getHeader("User-Agent")), request.getHeader("Referer") != null ? "si" : "no");
    }

    /** Toglie a capo e caratteri di controllo (nessuna falsa riga di log) e limita la lunghezza. */
    private static String pulisci(String valore) {
        if (valore == null) {
            return "-";
        }
        String senza = valore.replaceAll("[\\p{Cntrl}]", "_");
        return senza.length() > 200 ? senza.substring(0, 200) + "..." : senza;
    }
}
