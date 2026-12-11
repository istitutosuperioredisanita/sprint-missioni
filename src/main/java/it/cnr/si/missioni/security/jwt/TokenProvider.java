package it.cnr.si.missioni.security.jwt;

import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.User;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collection;
import java.util.Date;
import java.util.stream.Collectors;

@Component
public class TokenProvider {

    private static final Logger log = LoggerFactory.getLogger(TokenProvider.class);
    private static final String AUTHORITIES_KEY = "auth";
    private static final String SEGRETO_PREDEFINITO = "mySecretOAuthSecret";

    private final SecretKey key;
    private final long tokenValidityInMilliseconds;
    private final long tokenValidityInMillisecondsForRememberMe;

    public TokenProvider(
            @Value("${jhipster.security.authentication.oauth.secret:mySecretOAuthSecret}") String secret,
            @Value("${jhipster.security.authentication.oauth.tokenValidityInSeconds:1800}") long tokenValidityInSeconds
    ) {
        if (SEGRETO_PREDEFINITO.equals(secret) || secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            // con il segreto predefinito (pubblico nel codice) chiunque puo' firmare un token valido per qualsiasi utente
            log.error("jhipster.security.authentication.oauth.secret non configurato o piu' corto di 32 byte: "
                    + "impostare un segreto casuale di almeno 32 caratteri nella configurazione dell'ambiente");
        }
        byte[] keyBytes = secret.getBytes(StandardCharsets.UTF_8);
        // HMAC-SHA256 richiede almeno 32 byte — padding se necessario
        if (keyBytes.length < 32) {
            keyBytes = Arrays.copyOf(keyBytes, 32);
        }
        this.key = Keys.hmacShaKeyFor(keyBytes);
        this.tokenValidityInMilliseconds = tokenValidityInSeconds * 1000;
        this.tokenValidityInMillisecondsForRememberMe = tokenValidityInSeconds * 1000 * 24;
    }

    /** Durata del token senza "ricordami", in secondi (anche durata del cookie del login). */
    public long getTokenValidityInSeconds() {
        return tokenValidityInMilliseconds / 1000;
    }

    public String createToken(Authentication authentication, boolean rememberMe) {
        String authorities = authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .collect(Collectors.joining(","));

        long now = System.currentTimeMillis();
        Date validity = rememberMe
                ? new Date(now + tokenValidityInMillisecondsForRememberMe)
                : new Date(now + tokenValidityInMilliseconds);

        return Jwts.builder()
                .subject(authentication.getName())
                .claim(AUTHORITIES_KEY, authorities)
                .signWith(key)
                .expiration(validity)
                .compact();
    }

    public Authentication getAuthentication(String token) {
        Claims claims = Jwts.parser()
                .verifyWith(key)
                .build()
                .parseSignedClaims(token)
                .getPayload();

        Object authClaim = claims.get(AUTHORITIES_KEY);

        Collection<? extends GrantedAuthority> authorities =
                authClaim == null || authClaim.toString().isBlank()
                        ? java.util.List.of()
                        : Arrays.stream(authClaim.toString().split(","))
                        .map(String::trim)
                        .filter(s -> !s.isBlank())
                        .map(SimpleGrantedAuthority::new)
                        .collect(Collectors.toList());

        User principal = new User(claims.getSubject(), "", authorities);
        return new UsernamePasswordAuthenticationToken(principal, token, authorities);
    }

    public boolean validateToken(String authToken) {
        try {
            Jwts.parser().verifyWith(key).build().parseSignedClaims(authToken);
            return true;
        } catch (JwtException | IllegalArgumentException e) {
            return false;
        }
    }
}