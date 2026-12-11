package it.cnr.si.missioni.web.rest;

import com.fasterxml.jackson.annotation.JsonProperty;
import it.cnr.si.missioni.security.jwt.TokenCookie;
import it.cnr.si.missioni.security.jwt.TokenProvider;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;

@RestController
public class OAuthCompatibilityResource {

    private final TokenProvider tokenProvider;
    private final AuthenticationManager authenticationManager;
    /** Durata del token in secondi: la stessa proprieta' che usa TokenProvider per firmare la scadenza. */
    private final long durataToken;

    public OAuthCompatibilityResource(TokenProvider tokenProvider,
                                      AuthenticationManager authenticationManager,
                                      @Value("${jhipster.security.authentication.oauth.tokenValidityInSeconds:1800}") long durataToken) {
        this.tokenProvider = tokenProvider;
        this.authenticationManager = authenticationManager;
        this.durataToken = durataToken;
    }

    /**
     * Endpoint per l'accesso con utente e password del frontend. Il token va nel cookie HttpOnly (vedi TokenCookie),
     * che il frontend non legge e non salva; resta anche nel corpo per i client delle API che usano l'intestazione
     * Authorization.
     * Accetta la chiamata nel formato OAuth2 password grant:
     *   POST /oauth/token
     *   Content-Type: application/x-www-form-urlencoded
     *   username=...&amp;password=...&amp;grant_type=password&amp;...
     */
    @PostMapping(
            value = "/oauth/token",
            consumes = MediaType.APPLICATION_FORM_URLENCODED_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    public ResponseEntity<OAuthTokenResponse> token(
            @RequestParam("username") String username,
            @RequestParam("password") String password,
            @RequestParam(value = "grant_type", defaultValue = "password") String grantType,
            HttpServletRequest request
    ) {
        UsernamePasswordAuthenticationToken authToken =
                new UsernamePasswordAuthenticationToken(username, password);

        Authentication authentication = authenticationManager.authenticate(authToken);
        SecurityContextHolder.getContext().setAuthentication(authentication);

        String jwt = tokenProvider.createToken(authentication, false);

        long durata = durataToken;
        // Risposta compatibile con il formato OAuth2 che il frontend si aspetta
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, TokenCookie.crea(request, jwt, Duration.ofSeconds(durata)).toString())
                .body(new OAuthTokenResponse(jwt, durata));
    }

    /** Logout dell'accesso con utente e password: il browser cancella il cookie del token. */
    @PostMapping("/api/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request) {
        SecurityContextHolder.clearContext();
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, TokenCookie.cancella(request).toString())
                .build();
    }

    static class OAuthTokenResponse {

        @JsonProperty("access_token")
        private final String accessToken;

        @JsonProperty("token_type")
        private final String tokenType = "bearer";

        @JsonProperty("expires_in")
        private final long expiresIn;

        @JsonProperty("scope")
        private final String scope = "read write";

        OAuthTokenResponse(String accessToken, long expiresIn) {
            this.accessToken = accessToken;
            this.expiresIn = expiresIn;
        }

        public String getAccessToken() { return accessToken; }
        public String getTokenType() { return tokenType; }
        public long getExpiresIn() { return expiresIn; }
        public String getScope() { return scope; }
    }
}