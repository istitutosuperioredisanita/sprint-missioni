package it.cnr.si.missioni.security.jwt;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseCookie;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.Duration;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Token nel cookie HttpOnly del login (TokenCookie) e protezione CSRF di JWTFilter: per le richieste che modificano
 * dati il cookie vale solo con l'intestazione X-Requested-With, che il frontend aggiunge sempre e un altro sito no.
 */
class JWTFilterTest {

    private final TokenProvider provider = new TokenProvider("un-segreto-di-prova-lungo-almeno-32-byte!!", 1800);
    private final String jwt = provider.createToken(
            new UsernamePasswordAuthenticationToken("mario.rossi", null, List.of(new SimpleGrantedAuthority("ROLE_USER"))), false);

    @AfterEach
    void pulisci() {
        SecurityContextHolder.clearContext();
    }

    private String utente(MockHttpServletRequest request) throws Exception {
        SecurityContextHolder.clearContext();
        new JWTFilter(provider).doFilter(request, new MockHttpServletResponse(), new MockFilterChain());
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth == null ? null : auth.getName();
    }

    private MockHttpServletRequest conCookie(String metodo) {
        MockHttpServletRequest r = new MockHttpServletRequest(metodo, "/api/rest/ordiniMissione");
        r.setCookies(new Cookie(TokenCookie.NOME, jwt));
        return r;
    }

    @Test
    void cookieValidoPerLeLettureAncheSenzaIntestazione() throws Exception {
        assertEquals("mario.rossi", utente(conCookie("GET")));
    }

    @Test
    void cookieIgnoratoPerLeModificheSenzaIntestazione() throws Exception {
        for (String metodo : List.of("POST", "PUT", "DELETE", "PATCH")) {
            assertNull(utente(conCookie(metodo)), metodo + " senza X-Requested-With non deve autenticare");
        }
    }

    @Test
    void cookieValidoPerLeModificheConIntestazione() throws Exception {
        MockHttpServletRequest r = conCookie("POST");
        r.addHeader(JWTFilter.RICHIESTA_APPLICAZIONE, "XMLHttpRequest");
        assertEquals("mario.rossi", utente(r));
    }

    @Test
    void intestazioneAuthorizationSempreValida() throws Exception {
        MockHttpServletRequest r = new MockHttpServletRequest("POST", "/api/rest/ordiniMissione");
        r.addHeader("Authorization", "Bearer " + jwt);
        assertEquals("mario.rossi", utente(r));
    }

    @Test
    void cookieConTokenNonValidoNonAutentica() throws Exception {
        MockHttpServletRequest r = new MockHttpServletRequest("GET", "/api/rest/ordiniMissione");
        r.setCookies(new Cookie(TokenCookie.NOME, jwt + "manomesso"));
        assertNull(utente(r));
    }

    @Test
    void cookieDelLoginHttpOnlySameSiteStrictESecureInHttps() {
        MockHttpServletRequest https = new MockHttpServletRequest("POST", "/oauth/token");
        https.addHeader("X-Forwarded-Proto", "https");
        ResponseCookie c = TokenCookie.crea(https, jwt, Duration.ofSeconds(1800));
        assertTrue(c.isHttpOnly());
        assertTrue(c.isSecure());
        assertEquals("Strict", c.getSameSite());
        assertEquals("/", c.getPath());
        assertEquals(Duration.ofSeconds(1800), c.getMaxAge());

        ResponseCookie http = TokenCookie.crea(new MockHttpServletRequest("POST", "/oauth/token"), jwt, Duration.ofSeconds(1800));
        assertFalse(http.isSecure(), "in sviluppo (http) il cookie non puo' essere Secure");
    }

    @Test
    void logoutCancellaIlCookie() {
        ResponseCookie c = TokenCookie.cancella(new MockHttpServletRequest("POST", "/api/logout"));
        assertEquals("", c.getValue());
        assertEquals(Duration.ZERO, c.getMaxAge());
        assertTrue(c.isHttpOnly());
    }

    @Test
    void cookieNelContextPathDellApplicazione() {
        MockHttpServletRequest r = new MockHttpServletRequest("POST", "/missioni/oauth/token");
        r.setContextPath("/missioni");
        assertEquals("/missioni", TokenCookie.crea(r, jwt, Duration.ofSeconds(60)).getPath());
    }

    private List<String> avvisiTokenNellUrl(MockHttpServletRequest request) throws Exception {
        Logger logger = (Logger) LoggerFactory.getLogger(JWTFilter.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            utente(request);
            return appender.list.stream().filter(e -> e.getLevel() == Level.WARN).map(ILoggingEvent::getFormattedMessage).toList();
        } finally {
            logger.detachAppender(appender);
        }
    }

    @Test
    void tokenNellUrlFunzionaEVieneSegnalatoSenzaIlValore() throws Exception {
        MockHttpServletRequest r = new MockHttpServletRequest("GET", "/api/rest/public/print");
        r.setParameter("token", jwt);
        r.addHeader("User-Agent", "python-requests/2.31\nFALSA RIGA");
        r.addHeader("X-Forwarded-For", "10.1.2.3");
        List<String> avvisi = avvisiTokenNellUrl(r);
        assertEquals("mario.rossi", utente(r), "il ripiego deve continuare a funzionare");
        assertEquals(1, avvisi.size());
        String riga = avvisi.get(0);
        assertTrue(riga.contains("GET /api/rest/public/print"), riga);
        assertTrue(riga.contains("10.1.2.3") && riga.contains("python-requests/2.31"), riga);
        assertFalse(riga.contains(jwt), "il token non va scritto nel log");
        assertFalse(riga.contains("\n"), "nessun a capo: niente righe di log false");
    }

    @Test
    void nessunAvvisoConCookieOBearer() throws Exception {
        assertTrue(avvisiTokenNellUrl(conCookie("GET")).isEmpty());
        MockHttpServletRequest bearer = new MockHttpServletRequest("GET", "/api/rest/ordiniMissione");
        bearer.addHeader("Authorization", "Bearer " + jwt);
        assertTrue(avvisiTokenNellUrl(bearer).isEmpty());
    }
}
