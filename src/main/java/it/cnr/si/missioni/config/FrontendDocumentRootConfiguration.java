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

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.boot.web.servlet.server.ConfigurableServletWebServerFactory;
import org.springframework.context.annotation.Configuration;

import java.io.File;

/**
 * Con {@code mvn spring-boot:run} Spring Boot serve di default i file statici da {@code src/main/webapp}.
 * La pagina vera è quella compilata dal frontend-maven-plugin in
 * {@code target/www} (index.html con i bundle JS/CSS), quindi in sviluppo si usa quella cartella.
 * Vale con qualsiasi profilo (anche avviando la classe main da IntelliJ), ma solo se si esegue dal progetto
 * (esiste {@code src/main/webapp}) e la build è presente. Nella war la radice è già quella giusta e non interviene.
 */
@Configuration
public class FrontendDocumentRootConfiguration implements WebServerFactoryCustomizer<ConfigurableServletWebServerFactory> {

    private static final Logger log = LoggerFactory.getLogger(FrontendDocumentRootConfiguration.class);

    @Override
    public void customize(ConfigurableServletWebServerFactory factory) {
        if (!new File("src/main/webapp").isDirectory()) {
            return;
        }
        File root = new File("target/www");
        if (new File(root, "index.html").isFile()) {
            factory.setDocumentRoot(root.getAbsoluteFile());
            log.info("Frontend servito da {}", root.getAbsolutePath());
        } else {
            log.warn("target/www/index.html non trovato: l'interfaccia non verra' mostrata. Eseguire 'npm ci && npm run build' (o mvn senza -DskipFrontend)");
        }
    }
}
