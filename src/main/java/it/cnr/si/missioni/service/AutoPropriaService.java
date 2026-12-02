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

package it.cnr.si.missioni.service;


import it.cnr.si.missioni.awesome.exception.AwesomeException;
import it.cnr.si.missioni.domain.custom.persistence.AutoPropria;
import it.cnr.si.missioni.repository.AutoPropriaRepository;
import it.cnr.si.missioni.repository.DatiPatenteRepository;
import it.cnr.si.missioni.service.security.SecurityService;
import it.cnr.si.missioni.util.CodiciErrore;
import it.cnr.si.missioni.util.FormatiDocumenti;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import jakarta.persistence.OptimisticLockException;
import java.util.List;

/**
 * Service class for managing users.
 */
@Service
public class AutoPropriaService {

    private final Logger log = LoggerFactory.getLogger(AutoPropriaService.class);

    @Autowired
    private AutoPropriaRepository autoPropriaRepository;

    @Autowired
    private DatiPatenteRepository datiPatenteRepository;

    @Autowired
    private SecurityService securityService;

    @Transactional(readOnly = true)
    public List<AutoPropria> getAutoProprie(String user) {
        return autoPropriaRepository.getAutoProprie(user);
    }

    @Transactional(readOnly = true)
    public AutoPropria getAutoPropria(String user, String targa) {
        return autoPropriaRepository.getAutoPropria(user, targa);
    }

    // marca, modello e polizza di un'auto gia' registrata con la stessa targa (anche da un altro dipendente), per precompilare i dati
    @Transactional(readOnly = true)
    public AutoPropria getDatiAutoByTarga(String targa) {
        String normalizzata = FormatiDocumenti.normalizza(targa);
        if (StringUtils.isEmpty(normalizzata)) {
            return null;
        }
        List<AutoPropria> auto = autoPropriaRepository.getAutoProprieByTarga(normalizzata);
        return auto.isEmpty() ? null : auto.get(0);
    }

    @Transactional(propagation = Propagation.REQUIRED)
    public AutoPropria createAutoPropria(String user, AutoPropria autoPropria) throws AwesomeException,
            AwesomeException, OptimisticLockException {
        autoPropria.setUid(user);
        // senza i dati della patente non si possono inserire le auto proprie
        if (datiPatenteRepository.getDatiPatente(user) == null) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Prima di inserire un'auto propria è necessario inserire i dati della patente.");
        }
        autoPropria.setUser(securityService.getCurrentUserLogin());
        autoPropria.setToBeCreated();
        allineaDatiAutoGiaRegistrata(autoPropria);
        validaCRUD(autoPropria);
        autoPropria = autoPropriaRepository.save(autoPropria);
        log.debug("Created Information for User: {}", autoPropria);
        return autoPropria;
    }

    @Transactional(propagation = Propagation.REQUIRED)
    public AutoPropria updateAutoPropria(AutoPropria autoPropria) throws AwesomeException,
            AwesomeException, OptimisticLockException {

        AutoPropria autoPropriaDB = autoPropriaRepository.findById((Long) autoPropria.getId()).orElse(null);

        if (autoPropriaDB == null)
            throw new AwesomeException(CodiciErrore.ERRGEN, "Auto Propria da aggiornare inesistente.");

        autoPropriaDB.setMarca(autoPropria.getMarca());
        autoPropriaDB.setModello(autoPropria.getModello());
        autoPropriaDB.setTarga(autoPropria.getTarga());
        autoPropriaDB.setPolizzaAssicurativa(autoPropria.getPolizzaAssicurativa());
        autoPropriaDB.setToBeUpdated();
        // se la targa è cambiata e risulta già registrata da un altro dipendente, i dati dell'auto sono quelli già registrati
        if (!StringUtils.isEmpty(autoPropria.getTarga())
                && !FormatiDocumenti.normalizza(autoPropria.getTarga()).equals(autoPropriaDB.getTarga())) {
            allineaDatiAutoGiaRegistrata(autoPropriaDB);
        }

//		//effettuo controlli di validazione operazione CRUD
        validaCRUD(autoPropriaDB);

        autoPropria = autoPropriaRepository.save(autoPropriaDB);

        log.debug("Updated Information for Dati Patente: {}", autoPropria);
        return autoPropria;
    }

    @Transactional(propagation = Propagation.REQUIRED)
    public void deleteAutoPropria(Long idAutoPropria) throws AwesomeException, AwesomeException, OptimisticLockException {
        AutoPropria autoPropria = autoPropriaRepository.findById(idAutoPropria).orElse(null);

        //effettuo controlli di validazione operazione CRUD
        if (autoPropria != null) {
            autoPropria.setToBeDeleted();
            autoPropriaRepository.delete(autoPropria);
        }
    }

    // la stessa auto può essere usata da più dipendenti: se la targa è già registrata da un altro dipendente,
    // marca, modello e polizza non sono modificabili e vengono presi dall'auto già registrata
    private void allineaDatiAutoGiaRegistrata(AutoPropria autoPropria) {
        String targa = FormatiDocumenti.normalizza(autoPropria.getTarga());
        if (StringUtils.isEmpty(targa)) {
            return;
        }
        for (AutoPropria esistente : autoPropriaRepository.getAutoProprieByTarga(targa)) {
            if (esistente.getUid() != null && !esistente.getUid().equalsIgnoreCase(autoPropria.getUid())) {
                autoPropria.setMarca(esistente.getMarca());
                autoPropria.setModello(esistente.getModello());
                autoPropria.setPolizzaAssicurativa(esistente.getPolizzaAssicurativa());
                return;
            }
        }
    }

    private void validaCRUD(AutoPropria autoPropria) throws AwesomeException {
        if (autoPropria != null) {
            autoPropria.setTarga(FormatiDocumenti.validaTarga(autoPropria.getTarga()));
            if (StringUtils.isEmpty(autoPropria.getMarca())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": marca");
            } else if (StringUtils.isEmpty(autoPropria.getModello())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": modello");
            } else if (StringUtils.isEmpty(autoPropria.getTarga())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": targa");
            } else if (StringUtils.isEmpty(autoPropria.getPolizzaAssicurativa())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Polizza Assicurativa");
            }
        }
    }
}
