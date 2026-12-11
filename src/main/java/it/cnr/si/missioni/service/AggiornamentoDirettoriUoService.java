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
 */

package it.cnr.si.missioni.service;

import com.hazelcast.core.HazelcastInstance;
import com.hazelcast.cp.lock.FencedLock;
import it.cnr.si.missioni.service.ConfrontoDirettori.Esito;
import it.cnr.si.missioni.service.ConfrontoDirettori.Tipo;
import it.cnr.si.missioni.util.data.DatiUo;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Controlla, di norma una volta al mese (vedi CronConfigurationMissioni), se i direttori delle UO scritti
 * nella tabella DATI_UO sono ancora quelli di ACE e, se non lo sono, aggiorna la tabella e ricarica i dati.
 * Solo con il profilo iss (usa ACE ISS). Vedi ConfrontoDirettori per le regole.
 * <p>
 * Si occupa solo di UO gia' presenti in tabella: le UO nuove vanno inserite a mano (servono anche
 * ORDINE_DA_VALIDARE e FIRMA_SPESA, che ACE non conosce).
 */
@Profile("iss & !showcase")
@Service
public class AggiornamentoDirettoriUoService {
    private static final Logger LOGGER = LoggerFactory.getLogger(AggiornamentoDirettoriUoService.class);

    @Value("${cron.direttoriUo.name:direttoriUo}")
    private String lockKey;

    @Autowired
    private DatiUoRepository datiUoRepository;
    @Autowired
    private MissioniAceService missioniAceService;
    @Autowired
    private UoService uoService;
    @Autowired
    private ConfigService configService;
    @Autowired
    private HazelcastInstance hazelcastInstance;

    /**
     * Solo confronto: dice cosa cambierebbe, senza scrivere.
     */
    public List<Esito> verifica() {
        return esegui(false);
    }

    /**
     * Confronto e aggiornamento della tabella DATI_UO.
     */
    public List<Esito> aggiorna() {
        return esegui(true);
    }

    /**
     * Chiamato dal cron: un solo nodo del cluster per volta.
     */
    public void eseguiSchedulato() {
        FencedLock lock = hazelcastInstance.getCPSubsystem().getLock(lockKey);
        LOGGER.info("requested lock: {}", lockKey);
        try {
            if (lock.tryLock(2, TimeUnit.SECONDS)) {
                try {
                    LOGGER.info("got lock {}", lockKey);
                    aggiorna();
                } finally {
                    LOGGER.info("unlocking {}", lockKey);
                    lock.unlock();
                }
            } else {
                LOGGER.warn("unable to get lock {}", lockKey);
            }
        } catch (Exception e) {
            LOGGER.error("Errore nel controllo dei direttori delle UO", e);
        }
    }

    private List<Esito> esegui(boolean applica) {
        DatiUo dati = datiUoRepository.leggiDatiUo();
        // ACE e SIGLA vogliono il codice con il punto (000.009), la tabella lo ha senza (000009)
        List<Esito> esiti = ConfrontoDirettori.confronta(dati.getUo(),
                codice -> missioniAceService.leggiDirettoreDaAce(uoService.getUo(codice, true)));

        esiti.stream().filter(e -> e.tipo() == Tipo.ERRORE)
                .forEach(e -> LOGGER.warn("Direttore UO {}: lettura non riuscita ({})", e.codiceUo(), e.errore()));
        esiti.stream().filter(e -> e.tipo() == Tipo.SENZA_RISPOSTA)
                .forEach(e -> LOGGER.info("Direttore UO {}: ACE non ne restituisce, resta {}", e.codiceUo(), e.prima()));
        esiti.stream().filter(e -> e.tipo() == Tipo.AGGIORNATO || e.tipo() == Tipo.AGGIUNTO)
                .forEach(e -> LOGGER.info("Direttore UO {}: {} -> {}{}", e.codiceUo(), e.prima(), e.dopo(), applica ? "" : " (solo verifica)"));

        LOGGER.info("Direttori delle UO: {} invariati, {} aggiornati, {} aggiunti, {} senza risposta di ACE, {} errori",
                ConfrontoDirettori.conta(esiti, Tipo.INVARIATO), ConfrontoDirettori.conta(esiti, Tipo.AGGIORNATO),
                ConfrontoDirettori.conta(esiti, Tipo.AGGIUNTO), ConfrontoDirettori.conta(esiti, Tipo.SENZA_RISPOSTA),
                ConfrontoDirettori.conta(esiti, Tipo.ERRORE));

        if (applica) {
            if (ConfrontoDirettori.tuttiInErrore(esiti)) {
                LOGGER.error("Direttori delle UO: ACE o SIGLA non raggiungibili, la tabella DATI_UO non viene toccata");
                return esiti;
            }
            Map<String, String> daScrivere = ConfrontoDirettori.daScrivere(esiti);
            if (!daScrivere.isEmpty()) {
                int righe = datiUoRepository.aggiornaDirettori(daScrivere);
                LOGGER.info("Direttori delle UO: {} righe di DATI_UO aggiornate, ricarico i dati in memoria", righe);
                configService.reloadDatiUo();
            }
        }
        return esiti;
    }
}
