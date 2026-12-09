package it.cnr.si.missioni.config;

import org.springframework.boot.actuate.audit.AuditEventRepository;
import org.springframework.boot.actuate.audit.InMemoryAuditEventRepository;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Registro in memoria degli eventi di audit (accessi riusciti e falliti) letto dalla pagina Amministrazione > Audits
 * tramite l'endpoint /management/auditevents. Con Spring Boot 3 l'endpoint esiste solo se c'e' un
 * AuditEventRepository; la registrazione si spegne con management.auditevents.enabled=false (es. profilo dev).
 */
@Configuration
public class ActuatorAuditConfiguration {

    @Bean
    @ConditionalOnMissingBean
    public AuditEventRepository auditEventRepository() {
        return new InMemoryAuditEventRepository();
    }
}
