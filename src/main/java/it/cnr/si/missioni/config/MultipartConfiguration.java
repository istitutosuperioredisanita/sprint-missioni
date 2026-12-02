/*
 *  Copyright (C) 2023  Consiglio Nazionale delle Ricerche
 *
 *      This program is free software: you can redistribute it and/or modify
 *      it under the terms of the GNU Affero General Public License as
 *      published by the Free Software Foundation, either version 3 of the
 *      License, or (at your option) any later version.
 *
 *      This program is distributed in the hope that it will be useful,
 *      but WITHOUT ANY WARRANTY; without even the implied warranty of
 *      MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 *      GNU Affero General Public License for more details.
 *
 *      You should have received a copy of the GNU Affero General Public License
 *      along with this program.  If not, see <https://www.gnu.org/licenses/>.
 *
 *
 */


package it.cnr.si.missioni.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.MultipartConfigElement;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.boot.web.servlet.MultipartConfigFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.util.unit.DataSize;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

/** Manuali fino a 10 MB, tutti gli altri upload 5 MB (il limite del servlet è unico: per gli altri lo applica il filtro). */
@Configuration
public class MultipartConfiguration {

    private static final String PATH_UPLOAD_MANUALE = "/rest/public/manual/upload";
    private static final DataSize MAX_RICHIESTA_ALTRI_ALLEGATI = DataSize.ofMegabytes(5);

    @Bean
    public MultipartConfigElement multipartConfigElement() {
        MultipartConfigFactory factory = new MultipartConfigFactory();
        factory.setMaxFileSize(DataSize.ofMegabytes(10));
        factory.setMaxRequestSize(DataSize.ofMegabytes(11));
        return factory.createMultipartConfig();
    }

    @Bean
    public FilterRegistrationBean<OncePerRequestFilter> limiteAltriAllegati() {
        OncePerRequestFilter filter = new OncePerRequestFilter() {
            @Override
            protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                    throws ServletException, IOException {
                String contentType = request.getContentType();
                boolean multipart = contentType != null && contentType.toLowerCase().startsWith("multipart/");
                boolean manuale = request.getRequestURI().endsWith(PATH_UPLOAD_MANUALE);
                if (multipart && !manuale && request.getContentLengthLong() > MAX_RICHIESTA_ALTRI_ALLEGATI.toBytes()) {
                    response.setStatus(HttpServletResponse.SC_REQUEST_ENTITY_TOO_LARGE);
                    response.setContentType("application/json");
                    response.setCharacterEncoding(StandardCharsets.UTF_8.name());
                    response.getWriter().write("{\"isFromApplication\":true,\"message\":\"Il file è più grande del limite consentito per gli allegati ("
                            + MAX_RICHIESTA_ALTRI_ALLEGATI.toMegabytes() + " MB).\"}");
                    return;
                }
                chain.doFilter(request, response);
            }
        };
        return new FilterRegistrationBean<>(filter);
    }
}
