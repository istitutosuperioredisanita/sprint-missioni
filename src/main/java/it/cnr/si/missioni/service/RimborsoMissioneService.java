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


import it.cnr.si.missioni.amq.domain.Missione;
import it.cnr.si.missioni.amq.domain.TypeMissione;
import it.cnr.si.missioni.amq.domain.TypeTipoMissione;
import it.cnr.si.missioni.amq.service.RabbitMQService;
import it.cnr.si.missioni.awesome.exception.AwesomeException;
import it.cnr.si.missioni.awesome.exception.TaskIdNonTrovatoException;
import it.cnr.si.missioni.cmis.CMISFileAttachment;
import it.cnr.si.missioni.cmis.CMISRimborsoMissioneService;
import it.cnr.si.missioni.cmis.MimeTypes;
import it.cnr.si.missioni.cmis.MissioniCMISService;
import it.cnr.si.missioni.domain.custom.FlowResult;
import it.cnr.si.missioni.domain.custom.persistence.*;
import it.cnr.si.missioni.repository.OrdineMissioneRepository;
import it.cnr.si.missioni.repository.RimborsoMissioneRepository;
import it.cnr.si.missioni.repository.specification.SpecificationBuilder;
import it.cnr.si.missioni.service.security.SecurityService;
import it.cnr.si.missioni.util.*;
import it.cnr.si.missioni.util.data.UoForUsersSpecial;
import it.cnr.si.missioni.util.data.UsersSpecial;
import it.cnr.si.missioni.util.proxy.json.object.*;
import it.cnr.si.missioni.util.proxy.json.object.rimborso.MissioneBulk;
import it.cnr.si.missioni.util.proxy.json.service.*;
import it.cnr.si.missioni.web.filter.RimborsoMissioneFilter;
import it.cnr.si.missioni.web.filter.RimborsoMissioneFilterMapper;
import it.cnr.si.spring.storage.StorageObject;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.OptimisticLockException;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Lazy;
import org.springframework.core.env.Environment;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.io.InputStream;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;


/**
 * Service class for managing users.
 */
@Service
public class RimborsoMissioneService {

    private final Logger log = LoggerFactory.getLogger(RimborsoMissioneService.class);
    @Autowired
    UnitaOrganizzativaService unitaOrganizzativaService;
    @Autowired
    CdrService cdrService;
    @Autowired
    TerzoService terzoService;
    @Autowired
    ImpegnoGaeService impegnoGaeService;
    @Autowired
    ImpegnoService impegnoService;
    @Autowired
    NazioneService nazioneService;
    @Autowired
    TerzoPerCompensoService terzoPerCompensoService;
    @Autowired
    GaeService gaeService;
    @Autowired
    @Lazy
    private CMISRimborsoMissioneService cmisRimborsoMissioneService;
    @Autowired
    ProgettoService progettoService;
    @Autowired
    private UoService uoService;
    @Autowired
    private ParametriService parametriService;
    @Autowired
    private Environment env;
    @Autowired
    private AccountService accountService;
    @Autowired
    private OrdineMissioneService ordineMissioneService;
    @Autowired
    private RimborsoMissioneDettagliService rimborsoMissioneDettagliService;
    @Autowired
    @Lazy
    private RimborsoImpegniService rimborsoImpegniService;
    @Autowired
    @Lazy
    private PrintRimborsoMissioneService printRimborsoMissioneService;
    @Autowired
    private DatiIstitutoService datiIstitutoService;

    @Autowired
    private DatiSedeService datiSedeService;

    @Autowired(required = false)
    private RabbitMQService rabbitMQService;

    @Autowired(required = false)
    private MailService mailService;

    @Autowired
    private MissioneRespintaService missioneRespintaService;

    @Value("${spring.mail.messages.ritornoMissioneMittente.oggetto}")
    private String subjectReturnToSenderOrdine;

    @Value("${spring.mail.messages.invioRimborsoPerValidazioneDatiFinanziari.oggetto}")
    private String subjectSendToAdministrative;

    @Value("${spring.mail.messages.importoMissionePerResponsabileGruppo.oggetto}")
    private String oggettoImportoMissioneManager;

    @Value("${spring.mail.messages.approvazioneRimborsoMissione.oggetto}")
    private String approvazioneRimborsoMissione;

    @Value("${spring.mail.messages.erroreLetturaFlussoRimborso.oggetto}")
    private String subjectErrorFlowsRimborso;

    @Value("${spring.mail.messages.erroreLetturaFlussoRimborso.testo}")
    private String textErrorFlowsRimborso;

    @Autowired
    private MissioniCMISService missioniCMISService;

    @Autowired
    private SecurityService securityService;

    @Autowired
    private RimborsoMissioneRepository rimborsoMissRepository;

    @Autowired
    private RimborsoMissioneRepository rimborsoMissioneRepository;

    @Autowired
    private OrdineMissioneRepository ordineMissioneRepository;

    @PersistenceContext
    private EntityManager em;


    public Boolean isUserEnabledToViewMissione(RimborsoMissione rimborsoMissione) {
        return rimborsoMissione.getUid().equals(securityService.getCurrentUserLogin()) || accountService.isUserEnableToWorkUo(rimborsoMissione.getUoRich()) || accountService.isUserEnableToWorkUo(rimborsoMissione.getUoSpesa());
    }

    public RimborsoMissione getRimborsoMissione(Long idMissione, Boolean retrieveDetail, Boolean retrieveDataFromFlows) throws AwesomeException {
        RimborsoMissioneFilter filter = new RimborsoMissioneFilter();
        filter.setDaId(idMissione);
        filter.setaId(idMissione);
        RimborsoMissione rimborsoMissione = null;
        List<RimborsoMissione> listaRimborsiMissione = getRimborsiMissione(filter, false, true);
        if (listaRimborsiMissione != null && !listaRimborsiMissione.isEmpty()) {
            rimborsoMissione = listaRimborsiMissione.get(0);
            if (retrieveDetail) {
                retrieveDetails(rimborsoMissione);
            }
        }

        return rimborsoMissione;
    }

    @Transactional(propagation = Propagation.REQUIRED)
    public void retrieveDetails(RimborsoMissione rimborsoMissione) throws NumberFormatException, AwesomeException {
        List<RimborsoMissioneDettagli> list = rimborsoMissioneDettagliService.getRimborsoMissioneDettagli(Long.valueOf(rimborsoMissione.getId().toString()));
        rimborsoMissione.setRimborsoMissioneDettagli(list);
    }

    private boolean isDevProfile() {
        return env.acceptsProfiles(Costanti.SPRING_PROFILE_DEVELOPMENT);
    }

    public List<RimborsoMissione> getRimborsiMissioneForValidateFlows(RimborsoMissioneFilter filter, Boolean isServiceRest) throws AwesomeException {
        List<RimborsoMissione> lista = getRimborsiMissione(filter, isServiceRest, true);
        if (lista != null) {
            List<RimborsoMissione> listaNew = new ArrayList<RimborsoMissione>();
            for (RimborsoMissione rimborsoMissione : lista) {
                if (rimborsoMissione.isStatoInviatoAlFlusso() && !rimborsoMissione.isMissioneDaValidare()) {
                    rimborsoMissione.setStatoFlussoRitornoHome(Costanti.STATO_DA_AUTORIZZARE_PER_HOME);
                    listaNew.add(rimborsoMissione);
                } else {
                    if (rimborsoMissione.isMissioneDaValidare() && rimborsoMissione.isMissioneConfermata()) {
                        rimborsoMissione.setStatoFlussoRitornoHome(Costanti.STATO_DA_VALIDARE_PER_HOME);
                        listaNew.add(rimborsoMissione);
                    } else if (rimborsoMissione.isMissioneInserita()) {
                        rimborsoMissione.setStatoFlussoRitornoHome(Costanti.STATO_DA_CONFERMARE_PER_HOME);
                        listaNew.add(rimborsoMissione);
                    } else if (rimborsoMissione.isMissioneConfermata() && !rimborsoMissione.isMissioneDaValidare() && rimborsoMissione.isAllaValidazioneAmministrativa()) {
                        rimborsoMissione.setStatoFlussoRitornoHome(Costanti.STATO_ALLA_VALIDAZIONE_AMM_PER_HOME);
                        listaNew.add(rimborsoMissione);
                    }
                }
            }
            return listaNew;
        }
        return lista;
    }
    @Transactional(propagation = Propagation.REQUIRED)
    protected void aggiornaRimborsoMissioneRespinto(FlowResult result,
                                                    RimborsoMissione rimborsoMissioneDaAggiornare) throws AwesomeException {
        aggiornaValidazione(rimborsoMissioneDaAggiornare);
        rimborsoMissioneDaAggiornare.setCommentoFlusso(result.getCommento() == null ? null : (result.getCommento().length() > 1000 ? result.getCommento().substring(0, 1000) : result.getCommento()));
        rimborsoMissioneDaAggiornare.setStatoFlusso(FlowResult.STATO_FLUSSO_SCRIVANIA_MISSIONI.get(result.getStato()));
        rimborsoMissioneDaAggiornare.setStateFlows(result.getStato());
        rimborsoMissioneDaAggiornare.setStato(Costanti.STATO_INSERITO);
        rimborsoMissioneDaAggiornare.setValidato("N");
        updateRimborsoMissione(rimborsoMissioneDaAggiornare, true, null);
        missioneRespintaService.inserisciMissioneRespinta(result);
        try {
            mailService.sendEmail("Rimborso missione respinto", getTextMailRifiutoRimborso(rimborsoMissioneDaAggiornare), false, true, accountService.getEmail(rimborsoMissioneDaAggiornare.getUidInsert()));
        } catch (Exception e) {
            log.warn("Email di rifiuto non inviata per il rimborso {}: {}", rimborsoMissioneDaAggiornare.getId(), e.getMessage());
        }
    }

    public void aggiornaRimborsoMissioneAnnullato(RimborsoMissione rimborsoMissioneDaAggiornare)
            throws AwesomeException {
        rimborsoMissioneDaAggiornare.setStatoFlusso(Costanti.STATO_ANNULLATO);
        rimborsoMissioneDaAggiornare.setStato(Costanti.STATO_ANNULLATO);
        updateRimborsoMissione(rimborsoMissioneDaAggiornare, true, null);
    }

    @Transactional(propagation = Propagation.REQUIRED)
    public RimborsoMissione aggiornaRimborsoMissioneFirmato(RimborsoMissione rimborsoMissioneDaAggiornare)
            throws AwesomeException {

        retrieveDetails(rimborsoMissioneDaAggiornare);

        if (!rimborsoMissioneDaAggiornare.isTrattamentoAlternativoMissione()) {
            if (rimborsoMissioneDaAggiornare.getTotaleRimborsoSenzaSpeseAnticipate()
                    .compareTo(BigDecimal.ZERO) == 0) {
                rimborsoMissioneDaAggiornare.setStatoInvioSigla(Costanti.STATO_INVIO_DA_NON_COMUNICARE);
            } else {
                rimborsoMissioneDaAggiornare.setStatoInvioSigla(Costanti.STATO_INVIO_SIGLA_DA_COMUNICARE);
            }
        } else {
            rimborsoMissioneDaAggiornare.setStatoInvioSigla(Costanti.STATO_INVIO_SIGLA_DA_COMUNICARE);
        }

        LocalDate data = LocalDate.now();

        if (rimborsoMissioneDaAggiornare.getStatoInvioSigla().equals(Costanti.STATO_INVIO_SIGLA_DA_COMUNICARE)
                && data.getYear() > rimborsoMissioneDaAggiornare.getAnno()) {
            ribaltaMissione(rimborsoMissioneDaAggiornare, data.getYear());
        }

        DatiIstituto datiIstituto = datiIstitutoService.getDatiIstituto(
                Optional.ofNullable(rimborsoMissioneDaAggiornare.getUoRich())
                        .filter(s -> !s.equalsIgnoreCase("ZZZ.ZZZ"))
                        .orElseGet(() -> Optional.ofNullable(rimborsoMissioneDaAggiornare.getUoCompetenza())
                                .orElse(rimborsoMissioneDaAggiornare.getUoSpesa())),
                rimborsoMissioneDaAggiornare.getAnno()
        );

        DatiIstituto datiIstitutoSpesa = null;

        String emailRich = rimborsoMissioneDaAggiornare.getUid();

        if (rimborsoMissioneDaAggiornare.getUoRich() != null
                && rimborsoMissioneDaAggiornare.getUoSpesa() != null
                && !rimborsoMissioneDaAggiornare.getUoRich()
                .equals(rimborsoMissioneDaAggiornare.getUoSpesa())) {

            datiIstitutoSpesa = datiIstitutoService.getDatiIstituto(
                    rimborsoMissioneDaAggiornare.getUoSpesa(),
                    rimborsoMissioneDaAggiornare.getAnno()
            );
        }

        Set<UsersSpecial> utentiUnici = new HashSet<>();

        if (datiIstituto != null) {
            if (Utility.nvl(datiIstituto.getTipoMailDopoRimborso(), "N").equals("U")) {
                utentiUnici.addAll(accountService.getUserSpecialForUo(
                        rimborsoMissioneDaAggiornare.getUoRich(),
                        false
                ));
            }

            if (Utility.nvl(datiIstituto.getTipoMailDopoRimborso(), "N").equals("V")) {
                utentiUnici.addAll(accountService.getUserSpecialForUo(
                        rimborsoMissioneDaAggiornare.getUoRich(),
                        true
                ));
            }
        }

        if (emailRich != null) {
            UsersSpecial richiedente = accountService.findOrCreateUserSpecial(emailRich);
            if (richiedente != null) {
                utentiUnici.add(richiedente);
            }
        }

        if (datiIstitutoSpesa != null) {
            if (Utility.nvl(datiIstitutoSpesa.getTipoMailDopoRimborso(), "N").equals("U")) {
                utentiUnici.addAll(accountService.getUserSpecialForUo(
                        rimborsoMissioneDaAggiornare.getUoSpesa(),
                        false
                ));
            }

            if (Utility.nvl(datiIstitutoSpesa.getTipoMailDopoRimborso(), "N").equals("V")) {
                utentiUnici.addAll(accountService.getUserSpecialForUo(
                        rimborsoMissioneDaAggiornare.getUoSpesa(),
                        true
                ));
            }
        }

        rimborsoMissioneDaAggiornare.setStatoFlusso(Costanti.STATO_APPROVATO_FLUSSO);
        rimborsoMissioneDaAggiornare.setStato(Costanti.STATO_DEFINITIVO);

        RimborsoMissione rimborso =
                updateRimborsoMissione(rimborsoMissioneDaAggiornare, true, null);

        if (!utentiUnici.isEmpty()) {
            List<UsersSpecial> listaUtenti = new ArrayList<>(utentiUnici);

            mailService.sendEmail(
                    approvazioneRimborsoMissione,
                    getTextMailApprovazioneRimborso(rimborsoMissioneDaAggiornare),
                    false,
                    true,
                    mailService.prepareTo(listaUtenti)
            );
        }

        if (datiIstituto != null) {
            if (Utility.nvl(datiIstituto.getTipoMailDopoRimborso(), "N").equals("E")
                    && !StringUtils.isEmpty(datiIstituto.getMailNotificheRimborso())
                    && !datiIstituto.getMailNotificheRimborso().equals("N")) {

                mailService.sendEmail(
                        approvazioneRimborsoMissione,
                        getTextMailApprovazioneRimborso(rimborsoMissioneDaAggiornare),
                        false,
                        true,
                        datiIstituto.getMailNotificheRimborso()
                );
            }

            if (Utility.nvl(datiIstituto.getTipoMailDopoRimborso(), "N").equals("A")
                    && !StringUtils.isEmpty(datiIstituto.getMailDopoRimborso())) {

                mailService.sendEmail(
                        approvazioneRimborsoMissione,
                        getTextMailApprovazioneRimborso(rimborsoMissioneDaAggiornare),
                        false,
                        true,
                        datiIstituto.getMailDopoRimborso()
                );
            }
        }

        if (datiIstitutoSpesa != null) {
            if (Utility.nvl(datiIstitutoSpesa.getTipoMailDopoRimborso(), "N").equals("E")
                    && !StringUtils.isEmpty(datiIstitutoSpesa.getMailNotificheRimborso())
                    && !datiIstitutoSpesa.getMailNotificheRimborso().equals("N")) {

                mailService.sendEmail(
                        approvazioneRimborsoMissione,
                        getTextMailApprovazioneRimborso(rimborsoMissioneDaAggiornare),
                        false,
                        true,
                        datiIstitutoSpesa.getMailNotificheRimborso()
                );
            }

            if (Utility.nvl(datiIstitutoSpesa.getTipoMailDopoRimborso(), "N").equals("A")
                    && !StringUtils.isEmpty(datiIstitutoSpesa.getMailDopoRimborso())) {

                mailService.sendEmail(
                        approvazioneRimborsoMissione,
                        getTextMailApprovazioneRimborso(rimborsoMissioneDaAggiornare),
                        false,
                        true,
                        datiIstitutoSpesa.getMailDopoRimborso()
                );
            }
        }

        gestioneMailResponsabileGruppo(rimborsoMissioneDaAggiornare);
        popolaCoda(rimborso);

        return rimborso;
    }

    @Transactional(propagation = Propagation.REQUIRED)
    protected RimborsoMissione aggiornaRimborsoMissionePrimaFirma(RimborsoMissione rimborsoMissioneDaAggiornare)
            throws AwesomeException {
        rimborsoMissioneDaAggiornare.setStatoFlusso(Costanti.STATO_FIRMATO_PRIMA_FIRMA_FLUSSO);
        RimborsoMissione rimborso = updateRimborsoMissione(rimborsoMissioneDaAggiornare, true, null);
        return rimborso;
    }

    public void popolaCoda(RimborsoMissione rimborsoMissione) {
        if (Optional.ofNullable(rabbitMQService).isPresent()) {
            if (!isDevProfile()) {
                if (rimborsoMissione.getMatricola() != null) {
                    Account account = accountService.loadAccountFromUsername(rimborsoMissione.getUid());
                    String idSede = null;
                    if (account != null) {
                        idSede = account.getCodice_sede();
                    }
                    Missione missione = new Missione(TypeMissione.RIMBORSO, Long.valueOf(rimborsoMissione.getId().toString()), idSede,
                            rimborsoMissione.getMatricola(), rimborsoMissione.getDataInizioMissione(), rimborsoMissione.getDataFineMissione(), Long.valueOf(rimborsoMissione.getOrdineMissione().getId().toString()), rimborsoMissione.isMissioneEstera() ? TypeTipoMissione.ESTERA : TypeTipoMissione.ITALIA,
                            rimborsoMissione.getAnno(), rimborsoMissione.getNumero());
                    rabbitMQService.send(missione);
                }
            }
        }
    }

    @Transactional(propagation = Propagation.REQUIRED)
    public RimborsoMissione aggiornaRimborsoMissioneComunicata(RimborsoMissione rimborsoMissioneDaAggiornare, MissioneBulk missioneBulk)
            throws AwesomeException {
        rimborsoMissioneDaAggiornare.setEsercizioSigla(missioneBulk.getEsercizio());
        rimborsoMissioneDaAggiornare.setPgMissioneSigla(missioneBulk.getPgMissione());
        rimborsoMissioneDaAggiornare.setCdCdsSigla(missioneBulk.getCdCds());
        rimborsoMissioneDaAggiornare.setCdUoSigla(missioneBulk.getCdUnitaOrganizzativa());
        rimborsoMissioneDaAggiornare.setStatoInvioSigla(Costanti.STATO_INVIO_SIGLA_COMUNICATA);
        return updateRimborsoMissione(rimborsoMissioneDaAggiornare, true, null);
    }

    @Transactional(propagation = Propagation.REQUIRED)
    public RimborsoMissione updateRimborsoMissione(RimborsoMissione rimborsoMissione, String basePath) throws AwesomeException {
        return updateRimborsoMissione(rimborsoMissione, false, basePath);
    }

    private RimborsoMissione updateRimborsoMissione(RimborsoMissione rimborsoMissione, Boolean fromFlows, String basePath) throws AwesomeException {
        return updateRimborsoMissione(rimborsoMissione, fromFlows, false, basePath);
    }

    @Transactional(propagation = Propagation.REQUIRED)
    public RimborsoMissione updateRimborsoMissione(RimborsoMissione rimborsoMissione, Boolean fromFlows, Boolean confirm, String basePath) throws AwesomeException {
        if (!fromFlows && !isUserEnabledToViewMissione(rimborsoMissione)) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Non Autorizzato.");
        }
        RimborsoMissione rimborsoMissioneDB = rimborsoMissioneRepository.findById((Long) rimborsoMissione.getId()).orElse(null);
        boolean isRitornoMissioneMittente = false;
        boolean isRitornoMissioneAmministrativi = false;
        boolean emailToValidatorSent = false;

        if (rimborsoMissioneDB == null) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Rimborso Missione da aggiornare inesistente.");
        }

        try {
            em.lock(rimborsoMissioneDB, LockModeType.PESSIMISTIC_WRITE);
        } catch (OptimisticLockException e) {
            throw new AwesomeException(CodiciErrore.ERRGEN,
                    "Rimborso missione in modifica. Ripetere l'operazione. Id " + rimborsoMissioneDB.getId());
        }

        retrieveDetails(rimborsoMissioneDB);
        if (rimborsoMissioneDB.isMissioneConfermata() && !fromFlows && !Utility.nvl(rimborsoMissione.getDaValidazione(), "N").equals("D")) {
            rimborsoMissioneDB.setNoteRespingi(null);
            if (rimborsoMissioneDB.isStatoFlussoApprovato()) {
                throw new AwesomeException(CodiciErrore.ERRGEN, "Non è possibile modificare il rimborso della missione. E' già stato approvato.");
            }
            if (!rimborsoMissioneDB.isMissioneDaValidare() && !rimborsoMissioneDB.isAllaValidazioneAmministrativa()) {
                throw new AwesomeException(CodiciErrore.ERRGEN, "Non è possibile modificare il rimborso della missione. E' già stato avviato il flusso di approvazione.");
            }
        }

        calcSpeseTotRimborso(rimborsoMissione, rimborsoMissioneDB);
        calcSpeseTotNoAntRimborso(rimborsoMissione, rimborsoMissioneDB);

        if (Utility.nvl(rimborsoMissione.getDaValidazione(), "N").equals("S")) {
            if (!rimborsoMissioneDB.getStato().equals(Costanti.STATO_CONFERMATO)) {
                throw new AwesomeException(CodiciErrore.ERRGEN, "Rimborso missione non confermato.");
            }
            if (!rimborsoMissioneDB.isMissioneDaValidare() && !rimborsoMissioneDB.isAllaValidazioneAmministrativa()) {
                throw new AwesomeException(CodiciErrore.ERRGEN, "Rimborso missione già validato.");
            }
            if (rimborsoMissioneDB.isMissioneDaValidare()) {
                if (!accountService.isUserSpecialEnableToValidateOrder(securityService.getCurrentUserLogin(), rimborsoMissioneDB.getUoSpesa())) {
                    throw new AwesomeException(CodiciErrore.ERRGEN, "Utente non abilitato a validare i rimborsi di missione.");
                }
            }

            if (rimborsoMissioneDB.isAllaValidazioneAmministrativa()) {
                if (!accountService.isUserSpecialEnableToValidateOrder(securityService.getCurrentUserLogin(), rimborsoMissioneDB.getUoContrAmm())) {
                    throw new AwesomeException(CodiciErrore.ERRGEN, "Utente non abilitato a validare i rimborsi di missione.");
                }
            }

            validaCRUD(rimborsoMissione);
            aggiornaDatiRimborsoMissione(rimborsoMissione, confirm, rimborsoMissioneDB);

            if (confirm) {
                rimborsoMissioneDB.setValidato("S");
                rimborsoMissioneDB.setNoteRespingi(null);
            }

        } else if (Utility.nvl(rimborsoMissione.getDaValidazione(), "N").equals("D")) {
            if (rimborsoMissione.getEsercizioOriginaleObbligazione() == null || rimborsoMissione.getPgObbligazione() == null) {
                throw new AwesomeException(CodiciErrore.ERRGEN, "Per rendere definitivo il rimborso della missione è necessario valorizzare l'impegno.");
            }
            if (!StringUtils.isEmpty(rimborsoMissione.getGae())) {
                rimborsoMissioneDB.setGae(rimborsoMissione.getGae());
            }
            if (!StringUtils.isEmpty(rimborsoMissione.getVoce())) {
                rimborsoMissioneDB.setVoce(rimborsoMissione.getVoce());
            }
            if (!StringUtils.isEmpty(rimborsoMissione.getPgProgetto())) {
                rimborsoMissioneDB.setPgProgetto(rimborsoMissione.getPgProgetto());
            }
            rimborsoMissioneDB.setEsercizioOriginaleObbligazione(rimborsoMissione.getEsercizioOriginaleObbligazione());
            rimborsoMissioneDB.setPgObbligazione(rimborsoMissione.getPgObbligazione());
            rimborsoMissioneDB.setStato(Costanti.STATO_DEFINITIVO);
            rimborsoMissioneDB.setNoteRespingi(null);
        } else if (Utility.nvl(rimborsoMissione.getDaValidazione(), "N").equals("R")) {
            if (rimborsoMissione.isMissioneDaValidare()) {
                if (!accountService.isUserSpecialEnableToValidateOrder(securityService.getCurrentUserLogin(), rimborsoMissione.getUoSpesa())) {
                    throw new AwesomeException(CodiciErrore.ERRGEN, "Utente non abilitato a validare i rimborsi missione per la uo " + rimborsoMissione.getUoSpesa() + ".");
                }
                if (rimborsoMissioneDB.isStatoNonInviatoAlFlusso() || rimborsoMissioneDB.isMissioneDaValidare()) {
                    if (StringUtils.isEmpty(rimborsoMissione.getNoteRespingi())) {
                        throw new AwesomeException(CodiciErrore.ERRGEN, "Non è possibile respingere un rimborso missione senza indicarne il motivo.");
                    }
                    rimborsoMissioneDB.setStato(Costanti.STATO_INSERITO);
                    rimborsoMissioneDB.setNoteRespingi(rimborsoMissione.getNoteRespingi());
                    isRitornoMissioneMittente = true;
                } else {
                    throw new AwesomeException(CodiciErrore.ERRGEN, "Non è possibile respingere un rimborso missione se è stato già inviato al flusso.");
                }
            } else if (rimborsoMissione.getUoContrAmm() != null) {
                if (!accountService.isUserSpecialEnableToValidateOrder(securityService.getCurrentUserLogin(), rimborsoMissione.getUoContrAmm())) {
                    throw new AwesomeException(CodiciErrore.ERRGEN, "Utente non abilitato alla validazione amministrativa per la uo " + rimborsoMissione.getUoSpesa() + ".");
                }
                if (rimborsoMissioneDB.isStatoNonInviatoAlFlusso() || rimborsoMissioneDB.isAllaValidazioneAmministrativa()) {
                    if (StringUtils.isEmpty(rimborsoMissione.getNoteRespingi())) {
                        throw new AwesomeException(CodiciErrore.ERRGEN, "Non è possibile respingere un rimborso missione senza indicarne il motivo.");
                    }
                    rimborsoMissioneDB.setStato(Costanti.STATO_INSERITO);
                    rimborsoMissioneDB.setNoteRespingi(rimborsoMissione.getNoteRespingi());
                    rimborsoMissioneDB.setValidaAmm(null);
                    isRitornoMissioneMittente = true;
                    isRitornoMissioneAmministrativi = true;
                } else {
                    throw new AwesomeException(CodiciErrore.ERRGEN, "Non è possibile respingere un rimborso missione se è stato già inviato al flusso.");
                }
            } else {
                throw new AwesomeException(CodiciErrore.ERRGEN, "Operazione non consentita.");
            }
        } else {
            aggiornaDatiRimborsoMissione(rimborsoMissione, confirm, rimborsoMissioneDB);
        }

        if (confirm) {
//        	if (Utility.nvl(rimborsoMissioneDB.getTotaleRimborsoSenzaSpeseAnticipate()).subtract(Utility.nvl(rimborsoMissioneDB.getAnticipoImporto())).compareTo(BigDecimal.ZERO) < 0){
//				throw new AwesomeException(CodiciErrore.ERRGEN, "L'importo totale dei dettagli spesa non anticipati al netto dell'anticipo ricevuto è negativo.");
//        	}

            rimborsoMissioneDB.setStato(Costanti.STATO_CONFERMATO);
            rimborsoMissioneDB.setNoteRespingi(null);
        }

        rimborsoMissioneDB.setToBeUpdated();

        if (confirm) {
            DatiIstituto dati = datiIstitutoService.getDatiIstituto(rimborsoMissioneDB.getUoSpesa(), rimborsoMissioneDB.getAnno());
            Boolean controlloEsistenzaAllegati = Utility.nvl(dati.getObbligoAllegatiValidazione(), "S").equals("S") || !rimborsoMissioneDB.isMissioneDaValidare();
            if (assenzaDettagli(rimborsoMissioneDB, controlloEsistenzaAllegati) && (Utility.nvl(rimborsoMissione.getRimborso0(), "N").equals("N"))) {
                throw new AwesomeException(CodiciErrore.ERRGEN, "Non è possibile confermare un rimborso missione senza aver indicato nessun dettaglio di spesa.");
            }
            if (!assenzaDettagli(rimborsoMissione, controlloEsistenzaAllegati) && (Utility.nvl(rimborsoMissione.getRimborso0(), "N").equals("S"))) {
                throw new AwesomeException(CodiciErrore.ERRGEN, "Non è possibile confermare un rimborso missione con dettagli e ad importo 0.");
            }
        }
        //effettuo controlli di validazione operazione CRUD
        if (!Utility.nvl(rimborsoMissione.getDaValidazione(), "N").equals("R") && !fromFlows) {

            validaCRUD(rimborsoMissioneDB);
        }

        controlloCongruenzaTestataDettagli(rimborsoMissioneDB);

        //check privilegi utente e set validato
        if (!accountService.isUserSpecialEnableToValidateOrder(securityService.getCurrentUserLogin(), rimborsoMissione.getUoSpesa())) {
            rimborsoMissioneDB.setValidato("N");
        }

        if (confirm && !rimborsoMissioneDB.isMissioneDaValidare() && rimborsoMissioneDB.isPassataValidazioneAmministrativa()) {
            if (!accountService.isUserSpecialEnableToValidateOrder(securityService.getCurrentUserLogin(), rimborsoMissione.getUoSpesa())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, "Utente non abilitato a validare i rimborsi missione per la uo " + rimborsoMissione.getUoSpesa() + ".");
            }
            // invio in firma da parte del validatore: l'impegno non deve essere piu' provvisorio
            controlloImpegnoDefinitivo(rimborsoMissioneDB);
            cmisRimborsoMissioneService.avviaFlusso(rimborsoMissioneDB);
            rimborsoMissioneDB.setStateFlows(Costanti.STATO_FLUSSO_RIMBORSO_FROM_CMIS.get(Costanti.STATO_FIRMA_UO_RIMBORSO_FROM_CMIS));
        }
        rimborsoMissioneDB.setRimborsoMissioneDettagli(null);
        rimborsoMissioneRepository.save(rimborsoMissioneDB);

        log.debug("Updated Information for Rimborso Missione: {}", rimborsoMissioneDB);

        if (confirm && rimborsoMissioneDB.isMissioneDaValidare()) {
            sendMailToValidator(basePath, rimborsoMissioneDB);
        } else if (confirm && rimborsoMissioneDB.isAllaValidazioneAmministrativa()) {
            DatiIstituto datiIstituto = datiIstitutoService.getDatiIstituto(rimborsoMissioneDB.getUoSpesa(), rimborsoMissioneDB.getAnno());
            if (datiIstituto != null && datiIstituto.getUoContrAmm() != null && !emailToValidatorSent) {
                sendMailToValidator(basePath, rimborsoMissioneDB);
            }
        }
        if (isRitornoMissioneMittente) {
            missioneRespintaService.inserisciRimborsoMissioneRespinto(rimborsoMissioneDB);
            List<String> listaMail = new ArrayList<>();
            listaMail.add(getEmail(rimborsoMissioneDB.getUidInsert()));
            if (isRitornoMissioneAmministrativi) {
                List<UsersSpecial> lista = accountService.getUserSpecialForUoPerValidazione(rimborsoMissioneDB.getUoSpesa());
                if (lista != null && lista.size() > 0) {
                    List<String> listaMailAmm = mailService.preparaListaMail(lista);
                    listaMail.addAll(listaMailAmm);
                }
            }
            String[] elencoMail = mailService.preparaElencoMail(listaMail);
            mailService.sendEmail(subjectReturnToSenderOrdine, getTextMailReturnToSender(basePath, rimborsoMissioneDB), false, true, elencoMail);
        }

        return rimborsoMissioneDB;
    }

    private void calcSpeseTotRimborso(RimborsoMissione rimborsoMissione, RimborsoMissione rimborsoMissioneDB) {
        BigDecimal dbTotRimborso = Utility.nvl(rimborsoMissioneDB.getTotaleRimborsoComplessivo());
        BigDecimal calcTotRimborso = Utility.nvl(rimborsoMissione.getTotaleRimborso());
        BigDecimal toUpdateTotRimborso = Utility.nvl(rimborsoMissione.getTotaleRimborsoComplessivo());

        BigDecimal totSpeseRimborso = calcolaTot(dbTotRimborso, calcTotRimborso, toUpdateTotRimborso);
        rimborsoMissioneDB.setTotaleRimborsoComplessivo(totSpeseRimborso);
    }

    private void calcSpeseTotNoAntRimborso(RimborsoMissione rimborsoMissione, RimborsoMissione rimborsoMissioneDB) {
        BigDecimal dbTotRimborso = Utility.nvl(rimborsoMissioneDB.getTotaleRimborsoComplessivo());
        BigDecimal calcTotRimborso = Utility.nvl(rimborsoMissione.getTotaleRimborso());
        BigDecimal toUpdateTotRimborso = Utility.nvl(rimborsoMissione.getTotaleRimborsoComplessivo());

        BigDecimal totSpeseRimborso = calcolaTot(dbTotRimborso, calcTotRimborso, toUpdateTotRimborso);
        rimborsoMissioneDB.setTotaleRimborsoSenzaAnticipi(totSpeseRimborso);
    }

    private void gestioneMailResponsabileGruppo(RimborsoMissione rimborsoMissione) {

        // Controllo preliminare
        if (rimborsoMissione.getOrdineMissione() == null) {
            throw new AwesomeException(CodiciErrore.ERRGEN,
                    "Ordine Missione non presente nel rimborso missione con id " + rimborsoMissione.getId());
        }

        // Recupero OrdineMissione con eccezione se non trovato
        OrdineMissione ordineMissione = ordineMissioneRepository
                .findById((Long) rimborsoMissione.getOrdineMissione().getId())
                .orElseThrow(() -> new AwesomeException(
                        CodiciErrore.ERRGEN,
                        "Ordine Missione non trovato per id " + rimborsoMissione.getOrdineMissione().getId()
                ));

        // Se c'è un responsabile gruppo, invio mail
        if (ordineMissione.getResponsabileGruppo() != null) {
            mailService.sendEmail(
                    oggettoImportoMissioneManager + " " + getNominativo(rimborsoMissione.getUid()),
                    getTestoMailAumentoMissioneResponsabileGruppo(rimborsoMissione, ordineMissione),
                    false,
                    true,
                    accountService.getEmail(ordineMissione.getResponsabileGruppo())
            );
        }
    }

    private void sendMailToAdministrative(String basePath, RimborsoMissione rimborsoMissioneDB) {
        sendMailToAdministrative(basePath, rimborsoMissioneDB, rimborsoMissioneDB.getUoSpesa());
    }

    private void sendMailToAdministrative(String basePath, RimborsoMissione rimborsoMissioneDB, String uo) {
        DatiIstituto dati = datiIstitutoService.getDatiIstituto(uo, rimborsoMissioneDB.getAnno());
        String subjectMail = subjectSendToAdministrative + " " + getNominativo(rimborsoMissioneDB.getUid());
        String testoMail = getTextMailSendToAdministrative(basePath, rimborsoMissioneDB);
        if (dati != null && dati.getMailNotificheRimborso() != null && !dati.getMailNotificheRimborso().equals("N")) {
            mailService.sendEmail(subjectMail, testoMail, false, true, dati.getMailNotificheRimborso());
        } else {
            List<UsersSpecial> lista = accountService.getUserSpecialForUoPerValidazione(uo);
            sendMailToAdministrative(lista, testoMail, subjectMail);
        }
    }

    private void sendMailToAdministrative(List<UsersSpecial> lista, String testoMail, String oggetto) {
        if (lista != null && lista.size() > 0) {
            String[] elencoMail = mailService.prepareTo(lista);
            if (elencoMail != null && elencoMail.length > 0) {
                mailService.sendEmail(oggetto, testoMail, false, true, elencoMail);
            }
        }
    }

    private void sendMailToValidator(String basePath, RimborsoMissione rimborsoMissioneDB) {
        String testoMail = getTextMailToSendToValidator(basePath, rimborsoMissioneDB);
        String subjectMail = subjectSendToAdministrative + " " + getNominativo(rimborsoMissioneDB.getUid());
        List<UsersSpecial> listaValidatori = accountService.getUserSpecialForUoPerValidazione(rimborsoMissioneDB.getUoSpesa());
        sendMailToValidatori(listaValidatori, testoMail, subjectMail);
    }

    private void sendMailToValidatori(List<UsersSpecial> lista, String testoMail, String oggetto) {
        sendMailToGroup(lista, testoMail, oggetto);
    }

    private void sendMailToGroup(List<UsersSpecial> lista, String testoMail, String oggetto) {
        if (lista != null && lista.size() > 0) {
            String[] elencoMail = mailService.prepareTo(lista);
            if (elencoMail != null && elencoMail.length > 0) {
                mailService.sendEmail(oggetto, testoMail, false, true, elencoMail);
            }
        }
    }

    private void aggiornaDatiRimborsoMissione(RimborsoMissione rimborsoMissione, Boolean confirm,
                                              RimborsoMissione rimborsoMissioneDB) {
        rimborsoMissioneDB.setStato(rimborsoMissione.getStato());
        rimborsoMissioneDB.setStatoFlusso(rimborsoMissione.getStatoFlusso());
        rimborsoMissioneDB.setCdrSpesa(rimborsoMissione.getCdrSpesa());
        rimborsoMissioneDB.setCdsSpesa(rimborsoMissione.getCdsSpesa());
        if (rimborsoMissione.getUoSpesa() != null && rimborsoMissioneDB.getUoSpesa() != null &&
                !rimborsoMissione.getUoSpesa().equals(rimborsoMissioneDB.getUoSpesa())) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Non è possibile modificare la uo di Spesa. Nel caso fosse necessaria la modifica è necessario cancellare il rimborso missione e reinserirlo.");
        }
        rimborsoMissioneDB.setCdsCompetenza(rimborsoMissione.getCdsCompetenza());
        rimborsoMissioneDB.setUoCompetenza(rimborsoMissione.getUoCompetenza());
        rimborsoMissioneDB.setCommentoFlusso(rimborsoMissione.getCommentoFlusso());
        rimborsoMissioneDB.setDomicilioFiscaleRich(rimborsoMissione.getDomicilioFiscaleRich());
        rimborsoMissioneDB.setDataInizioMissione(rimborsoMissione.getDataInizioMissione());
        rimborsoMissioneDB.setDataFineMissione(rimborsoMissione.getDataFineMissione());
        rimborsoMissioneDB.setDestinazione(rimborsoMissione.getDestinazione());

        rimborsoMissioneDB.setGae(rimborsoMissione.getGae());

        rimborsoMissioneDB.setPgProgetto(rimborsoMissione.getPgProgetto());

        rimborsoMissioneDB.setNote(rimborsoMissione.getNote());
        rimborsoMissioneDB.setUoContrAmm(rimborsoMissione.getUoContrAmm());
        rimborsoMissioneDB.setNoteSegreteria(rimborsoMissione.getNoteSegreteria());
        if (confirm) {
            aggiornaValidazione(rimborsoMissioneDB);
        } else {
            rimborsoMissioneDB.setValidato(rimborsoMissione.getValidato());
            rimborsoMissioneDB.setValidaAmm(rimborsoMissione.getValidaAmm());
        }
        rimborsoMissioneDB.setOggetto(rimborsoMissione.getOggetto());
        rimborsoMissioneDB.setTipoMissione(rimborsoMissione.getTipoMissione());
        rimborsoMissioneDB.setVoce(rimborsoMissione.getVoce());
        rimborsoMissioneDB.setTrattamento(rimborsoMissione.getTrattamento());
        rimborsoMissioneDB.setNazione(rimborsoMissione.getNazione());

        rimborsoMissioneDB.setNoteUtilizzoTaxiNoleggio(rimborsoMissione.getNoteUtilizzoTaxiNoleggio());
        rimborsoMissioneDB.setUtilizzoAutoNoleggio(rimborsoMissione.getUtilizzoAutoNoleggio());
        rimborsoMissioneDB.setUtilizzoTaxi(rimborsoMissione.getUtilizzoTaxi());
//        rimborsoMissioneDB.setPgProgetto(rimborsoMissione.getPgProgetto());
//        rimborsoMissioneDB.setPgProgetto(rimborsoMissione.getPgProgetto());
        rimborsoMissioneDB.setEsercizioOriginaleObbligazione(rimborsoMissione.getEsercizioOriginaleObbligazione());
        rimborsoMissioneDB.setPgObbligazione(rimborsoMissione.getPgObbligazione());

        rimborsoMissioneDB.setDataInizioEstero(rimborsoMissione.getDataInizioEstero());
        rimborsoMissioneDB.setDataFineEstero(rimborsoMissione.getDataFineEstero());
        rimborsoMissioneDB.setCdTerzoSigla(rimborsoMissione.getCdTerzoSigla());
        rimborsoMissioneDB.setModpag(rimborsoMissione.getModpag());
        rimborsoMissioneDB.setIban(rimborsoMissione.getIban());
        rimborsoMissioneDB.setPgBanca(rimborsoMissione.getPgBanca());
        rimborsoMissioneDB.setTipoPagamento(rimborsoMissione.getTipoPagamento());
        rimborsoMissioneDB.setAnticipoRicevuto(rimborsoMissione.getAnticipoRicevuto());
        rimborsoMissioneDB.setAnticipoAnnoMandato(rimborsoMissione.getAnticipoAnnoMandato());
        rimborsoMissioneDB.setAnticipoNumeroMandato(rimborsoMissione.getAnticipoNumeroMandato());
        rimborsoMissioneDB.setAnticipoImporto(rimborsoMissione.getAnticipoImporto());
        rimborsoMissioneDB.setAltreSpeseAntDescrizione(rimborsoMissione.getAltreSpeseAntDescrizione());
        rimborsoMissioneDB.setAltreSpeseAntImporto(rimborsoMissione.getAltreSpeseAntImporto());
        rimborsoMissioneDB.setSpeseTerziImporto(rimborsoMissione.getSpeseTerziImporto());
        rimborsoMissioneDB.setSpeseTerziRicevute(rimborsoMissione.getSpeseTerziRicevute());
        rimborsoMissioneDB.setRimborso0(rimborsoMissione.getRimborso0());
//			rimborsoMissioneDB.setOrdineMissione(rimborsoMissione.getOrdineMissione());
        rimborsoMissioneDB.setInquadramento(rimborsoMissione.getInquadramento());
        rimborsoMissioneDB.setCdCdsSigla(rimborsoMissione.getCdCdsSigla());
        rimborsoMissioneDB.setCdUoSigla(rimborsoMissione.getCdUoSigla());
        rimborsoMissioneDB.setEsercizioSigla(rimborsoMissione.getEsercizioSigla());
        rimborsoMissioneDB.setPgMissioneSigla(rimborsoMissione.getPgMissioneSigla());
        rimborsoMissioneDB.setStatoInvioSigla(rimborsoMissione.getStatoInvioSigla());
        rimborsoMissioneDB.setCdTipoRapporto(rimborsoMissione.getCdTipoRapporto());
        rimborsoMissioneDB.setPersonaleAlSeguito(rimborsoMissione.getPersonaleAlSeguito());
        //rimborsoMissioneDB.setUtilizzoAutoServizio(rimborsoMissione.getUtilizzoAutoServizio());
        rimborsoMissioneDB.setCug(rimborsoMissione.getCug());
        rimborsoMissioneDB.setPresidente(rimborsoMissione.getPresidente());
        rimborsoMissioneDB.setCup(rimborsoMissione.getCup());
//			rimborsoMissioneDB.setNoteDifferenzeOrdine(rimborsoMissione.getNoteDifferenzeOrdine());
        rimborsoMissioneDB.setLivelloRich(rimborsoMissione.getLivelloRich());
        rimborsoMissioneDB.setQualificaRich(rimborsoMissione.getQualificaRich());
        applicaDatiMandatoOrdine(rimborsoMissioneDB, false);
    }

    /**
     * Se l'ordine ha la richiesta di anticipo, i dati di pagamento e del mandato sono quelli salvati
     * in definitivo dai validatori sull'ordine firmato. Senza mandato definitivo il rimborso non può
     * essere inserito (controlloDefinitivo); i rimborsi già esistenti mantengono i propri dati.
     */
    private void applicaDatiMandatoOrdine(RimborsoMissione rimborsoMissione, boolean controlloDefinitivo) throws AwesomeException {
        if (rimborsoMissione.getOrdineMissione() == null || rimborsoMissione.getOrdineMissione().getId() == null) {
            return;
        }
        OrdineMissione ordineMissione = ordineMissioneRepository
                .findById((Long) rimborsoMissione.getOrdineMissione().getId()).orElse(null);
        if (ordineMissione == null) {
            return;
        }
        OrdineMissioneAnticipo anticipo = ordineMissioneService.getAnticipo(ordineMissione);
        if (anticipo == null) {
            return;
        }
        if (!Boolean.TRUE.equals(anticipo.isMandatoDefinitivo())) {
            if (controlloDefinitivo) {
                throw new AwesomeException(CodiciErrore.ERRGEN, "Non è possibile inserire il rimborso: per l'ordine di missione "
                        + ordineMissione.getAnno() + "/" + ordineMissione.getNumero()
                        + " è stato richiesto l'anticipo e i dati del mandato non sono ancora stati salvati.");
            }
            return;
        }
        rimborsoMissione.setModpag(anticipo.getModpag());
        rimborsoMissione.setTipoPagamento(anticipo.getTipoPagamento());
        rimborsoMissione.setPgBanca(anticipo.getPgBanca());
        rimborsoMissione.setIban(anticipo.getIban());
        rimborsoMissione.setAnticipoRicevuto(Utility.nvl(anticipo.getAnticipoRicevuto(), "N"));
        rimborsoMissione.setAnticipoAnnoMandato(anticipo.getAnticipoAnnoMandato());
        rimborsoMissione.setAnticipoNumeroMandato(anticipo.getAnticipoNumeroMandato());
        rimborsoMissione.setAnticipoImporto(anticipo.getAnticipoImporto());
    }

    private String getEmail(String user) {
        Account utente = accountService.loadAccountFromUsername(user);
        return utente.getEmail_comunicazioni();
    }

    private String getNominativo(String user) {
        Account utente = accountService.loadAccountFromUsername(user);
        return utente.getCognome() + " " + utente.getNome();
    }


    private void controlloCongruenzaTestataDettagli(RimborsoMissione rimborsoMissione) {
        if (rimborsoMissione.getRimborsoMissioneDettagli() != null && !rimborsoMissione.getRimborsoMissioneDettagli().isEmpty()) {
            for (RimborsoMissioneDettagli dettaglio : rimborsoMissione.getRimborsoMissioneDettagli()) {
                if (dettaglio.getDataSpesa().isAfter(DateUtils.getDateWithDefaultZoneId(rimborsoMissione.getDataFineMissione()).toLocalDate())) {
                    throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.DATI_INCONGRUENTI + ": La Data di Fine Missione non può essere precedente alla data di una spesa indicata nei dettagli.");
                }
                if (dettaglio.getDataSpesa().isBefore(DateUtils.getDateWithDefaultZoneId(rimborsoMissione.getDataInizioMissione()).toLocalDate())) {
                    throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.DATI_INCONGRUENTI + ": La Data di Inizio Missione non può essere successiva alla data di una spesa indicata nei dettagli.");
                }
            }
        }
    }

    private Boolean assenzaDettagli(RimborsoMissione rimborsoMissione, Boolean controlloEsistenzaAllegati) throws AwesomeException {
        if (rimborsoMissione.getRimborsoMissioneDettagli() == null || rimborsoMissione.getRimborsoMissioneDettagli().isEmpty() &&
                !rimborsoMissione.isTrattamentoAlternativoMissione()) {
            return true;
        } else {
            if (controlloEsistenzaAllegati) {
                cmisRimborsoMissioneService.controlloEsitenzaGiustificativoDettaglio(rimborsoMissione);
            }
        }
        return false;
    }

    @Transactional
    public void deleteRimborsoMissione(Long idRimborsoMissione) throws AwesomeException {

        RimborsoMissione rimborsoMissione = rimborsoMissioneRepository.findById(idRimborsoMissione)
                .orElseThrow(() -> new AwesomeException(
                        CodiciErrore.ERRGEN,
                        "Rimborso Missione non trovato per id " + idRimborsoMissione
                ));

        if (!isUserEnabledToViewMissione(rimborsoMissione)) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Non autorizzato a visualizzare la missione.");
        }

        // Controlli CRUD GUI
        controlloOperazioniCRUDDaGui(rimborsoMissione);

        rimborsoMissioneDettagliService.cancellaRimborsoMissioneDettagli(rimborsoMissione, false);
        rimborsoImpegniService.cancellaRimborsoImpegni(rimborsoMissione);

        // Aggiornamento stato
        rimborsoMissione.setStato(Costanti.STATO_ANNULLATO);
        rimborsoMissione.setToBeUpdated();

        // Eventuale annullamento flusso CMIS
        if (rimborsoMissione.isStatoRespintoFlusso() && !StringUtils.isEmpty(rimborsoMissione.getIdFlusso())) {
            try {
                cmisRimborsoMissioneService.annullaFlusso(rimborsoMissione);
            } catch (TaskIdNonTrovatoException e) {
                log.error("Nessun task attivo da annullare trovato per il rimborso "
                        + rimborsoMissione.getUid());
            }
        }

        rimborsoMissioneRepository.save(rimborsoMissione);
    }


    public void controlloOperazioniCRUDDaGui(RimborsoMissione rimborsoMissione) {
        if (!rimborsoMissione.isMissioneInserita()) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Non è possibile effettuare l'operazione su un Rimborso che non si trova in uno stato " + Costanti.STATO.get(Costanti.STATO_INSERITO));
        }
    }

    public RimborsoMissione getRimborsoMissione(Long idMissione, Boolean retrieveDetail) throws AwesomeException {
        return getRimborsoMissione(idMissione, retrieveDetail, false);
    }

    public List<RimborsoMissione> getRimborsoMissione(RimborsoMissioneFilter filter, Boolean isServiceRest) throws AwesomeException {
        return getRimborsiMissione(filter, isServiceRest, false);
    }

    public List<RimborsoMissione> getRimborsiMissione(RimborsoMissioneFilter filter, Boolean isServiceRest) throws AwesomeException {
        return getRimborsiMissione(filter, isServiceRest, false);
    }


    public List<RimborsoMissione> getRimborsiMissione(RimborsoMissioneFilter filter,
                                                      Boolean isServiceRest,
                                                      Boolean isForValidateFlows) throws AwesomeException {

        Specification<RimborsoMissione> spec = RimborsoMissioneFilterMapper.mapBaseFilters(filter);

        if (filter != null) {

            // Se impostati sia user che uoRich, resetta uoRich
            if (filter.getUoRich() != null && filter.getUser() != null) {
                filter.setUoRich(null);
            }

            // --- Ramo daCron ---
            if ("S".equals(Utility.nvl(filter.getDaCron(), "N"))) {
                // Nessun filtro utente aggiuntivo
            }

            // --- Ramo toFinal ---
            else if ("S".equals(Utility.nvl(filter.getToFinal(), "N"))) {
                if (StringUtils.isEmpty(filter.getUoRich())) {
                    throw new AwesomeException(CodiciErrore.ERRGEN,
                            "Non è stata selezionata la uo per rendere definitivi rimborsi di missione.");
                }
                UsersSpecial userSpecial = accountService.getUoForUsersSpecial(SecurityUtils.getCurrentUser().getName());
                boolean uoAbilitata = false;
                if (userSpecial != null && !"S".equals(userSpecial.getAll())) {
                    if (userSpecial.getUoForUsersSpecials() != null && !userSpecial.getUoForUsersSpecials().isEmpty()) {
                        for (UoForUsersSpecial uoUser : userSpecial.getUoForUsersSpecials()) {
                            if (uoService.getUoSigla(uoUser).equals(filter.getUoRich())) {
                                uoAbilitata = true;
                                if (!"S".equals(Utility.nvl(uoUser.getRendi_definitivo(), "N"))) {
                                    throw new AwesomeException(CodiciErrore.ERRGEN,
                                            "L'utente non è abilitato a rendere definitivi rimborsi di missione.");
                                }
                            }
                        }
                    }
                }
                if (!uoAbilitata) {
                    throw new AwesomeException(CodiciErrore.ERRGEN,
                            "L'utente non è abilitato a rendere definitivi rimborsi di missione.");
                }

                spec = new SpecificationBuilder<RimborsoMissione>()
                        .and(spec)
                        .and((root, query, cb) -> cb.equal(root.get("statoFlusso"), Costanti.STATO_APPROVATO_FLUSSO))
                        .and((root, query, cb) -> cb.equal(root.get("stato"), Costanti.STATO_CONFERMATO))
                        .and((root, query, cb) -> cb.equal(root.get("validato"), "S"))
                        .build();
            }

            // --- Ramo normale ---
            else {
                String currentUser = SecurityUtils.getCurrentUser().getName();
                SpecificationBuilder<RimborsoMissione> sb = new SpecificationBuilder<RimborsoMissione>().and(spec);

                if (!isForValidateFlows) {
                    if (!StringUtils.isEmpty(filter.getUser())) {
                        sb.and((root, query, cb) -> cb.equal(root.get("uid"), filter.getUser()));
                    } else if (StringUtils.isEmpty(filter.getUoRich())) {
                        sb.and((root, query, cb) -> cb.equal(root.get("uid"), currentUser));
                    }
                } else {
                    UsersSpecial userSpecial = accountService.getUoForUsersSpecial(currentUser);
                    if (userSpecial != null && !"S".equals(userSpecial.getAll())
                            && userSpecial.getUoForUsersSpecials() != null
                            && !userSpecial.getUoForUsersSpecials().isEmpty()) {

                        List<Specification<RimborsoMissione>> uoSpecs = new ArrayList<>();
                        for (UoForUsersSpecial uoUser : userSpecial.getUoForUsersSpecials()) {
                            final String uoSigla = uoService.getUoSigla(uoUser);
                            uoSpecs.add((root, query, cb) -> cb.equal(root.get("uoRich"), uoSigla));
                            uoSpecs.add((root, query, cb) -> cb.equal(root.get("uoSpesa"), uoSigla));
                            uoSpecs.add((root, query, cb) -> cb.equal(root.get("uoCompetenza"), uoSigla));
                            uoSpecs.add((root, query, cb) -> cb.equal(root.get("uoContrAmm"), uoSigla));
                        }

                        Specification<RimborsoMissione> uoDisjunction = uoSpecs.stream()
                                .reduce(Specification::or)
                                .orElse(null);

                        if (uoDisjunction != null) {
                            sb.and(uoDisjunction);
                        } else {
                            sb.and((root, query, cb) -> cb.equal(root.get("uid"), currentUser));
                        }
                    } else {
                        sb.and((root, query, cb) -> cb.equal(root.get("uid"), currentUser));
                    }
                }

                // Escludi stati annullati
                if (!"S".equals(Utility.nvl(filter.getIncludiMissioniAnnullate()))
                        && !(filter.getDaId() != null && filter.getaId() != null
                        && filter.getDaId().compareTo(filter.getaId()) == 0)) {
                    sb.and((root, query, cb) -> cb.notEqual(root.get("stato"), Costanti.STATO_ANNULLATO))
                            .and((root, query, cb) -> cb.notEqual(root.get("stato"), Costanti.STATO_ANNULLATO_DOPO_APPROVAZIONE));
                }

                // Filtro statoFlusso per REST + validateFlows
                if (Boolean.TRUE.equals(isServiceRest) && Boolean.TRUE.equals(isForValidateFlows)) {
                    List<String> listaStatiFlusso = Arrays.asList(
                            Costanti.STATO_INVIATO_FLUSSO,
                            Costanti.STATO_FIRMATO_PRIMA_FIRMA_FLUSSO,
                            Costanti.STATO_INSERITO,
                            Costanti.STATO_RESPINTO_UO_FLUSSO,
                            Costanti.STATO_RESPINTO_UO_SPESA_FLUSSO
                    );
                    sb.and((root, query, cb) -> cb.or(
                            root.get("statoFlusso").in(listaStatiFlusso),
                            cb.equal(root.get("stato"), Costanti.STATO_INSERITO)
                    ));
                }

                // Filtro UO
                if (filter.getUoRich() != null && !"S".equals(filter.getDaCron())) {
                    if (accountService.isUserEnableToWorkUo(filter.getUoRich())) {
                        sb.and((root, query, cb) -> cb.or(
                                cb.equal(root.get("uoRich"), filter.getUoRich()),
                                cb.equal(root.get("uoSpesa"), filter.getUoRich()),
                                cb.equal(root.get("uoCompetenza"), filter.getUoRich()),
                                cb.equal(root.get("uoContrAmm"), filter.getUoRich())
                        ));
                    } else {
                        throw new AwesomeException(CodiciErrore.ERRGEN,
                                "L'utente " + currentUser + " non è abilitato a vedere i dati della uo " + filter.getUoRich());
                    }
                }

                spec = sb.build();
            }

            // Rimborsi annullabili: esclusi quelli che hanno già un annullamento in fase di inserimento
            if ("S".equals(Utility.nvl(filter.getDaAnnullare(), "N"))) {
                spec = spec.and((root, query, cb) -> {
                    Subquery<Long> sub = query.subquery(Long.class);
                    Root<AnnullamentoRimborsoMissione> ann = sub.from(AnnullamentoRimborsoMissione.class);
                    sub.select(ann.get("id"))
                            .where(cb.equal(ann.get("rimborsoMissione").get("id"), root.get("id")),
                                    cb.notEqual(ann.get("stato"), Costanti.STATO_ANNULLATO));
                    return cb.not(cb.exists(sub));
                });
            }
        }

        Sort sort = Sort.by(Sort.Order.desc("dataInserimento"))
                .and(Sort.by(Sort.Order.desc("anno")))
                .and(Sort.by(Sort.Order.desc("numero")));

        return rimborsoMissRepository.findAll(spec, sort);
    }

    @Transactional
    public RimborsoMissione createRimborsoMissione(RimborsoMissione rimborsoMissione)
            throws AwesomeException {

        applicaDatiMandatoOrdine(rimborsoMissione, true);
        controlloDatiObbligatoriDaGUI(rimborsoMissione);
        inizializzaCampiPerInserimento(rimborsoMissione);
        validaCRUD(rimborsoMissione);

        rimborsoMissione = rimborsoMissioneRepository.save(rimborsoMissione);

        if (!StringUtils.isEmpty(rimborsoMissione.getPgObbligazione())) {
            creaRimborsoImpegni(rimborsoMissione);
        }

        log.info("Creato Rimborso Missione {}", rimborsoMissione.getId());

        return rimborsoMissione;
    }


    private void creaRimborsoImpegni(
            RimborsoMissione rimborsoMissione) throws AwesomeException {
        RimborsoImpegni rimborsoImpegni = new RimborsoImpegni();
        rimborsoImpegni.setEsercizioObbligazione(rimborsoMissione.getEsercizioObbligazione());
        rimborsoImpegni.setCdCdsObbligazione(rimborsoMissione.getCdCdsObbligazione());
        rimborsoImpegni.setEsercizioOriginaleObbligazione(rimborsoMissione.getEsercizioOriginaleObbligazione());
        rimborsoImpegni.setPgObbligazione(rimborsoMissione.getPgObbligazione());
        rimborsoImpegni.setRimborsoMissione(rimborsoMissione);

        rimborsoImpegniService.createRimborsoImpegni(rimborsoImpegni);
    }

    private void inizializzaCampiPerInserimento(
            RimborsoMissione rimborsoMissione) throws AwesomeException {
        rimborsoMissione.setUidInsert(securityService.getCurrentUserLogin());
        rimborsoMissione.setUser(securityService.getCurrentUserLogin());
        if (StringUtils.isEmpty(rimborsoMissione.getTrattamento())) {
            rimborsoMissione.setTrattamento("R");
        }
        if (StringUtils.isEmpty(rimborsoMissione.getUtilizzoAutoNoleggio())) {
            rimborsoMissione.setUtilizzoAutoNoleggio("N");
        }
        if (StringUtils.isEmpty(rimborsoMissione.getUtilizzoTaxi())) {
            rimborsoMissione.setUtilizzoTaxi("N");
        }
        if (StringUtils.isEmpty(rimborsoMissione.getUtilizzoAutoServizio())) {
            rimborsoMissione.setUtilizzoAutoServizio("N");
        }
        if (StringUtils.isEmpty(rimborsoMissione.getPersonaleAlSeguito())) {
            rimborsoMissione.setPersonaleAlSeguito("N");
        }
        if (StringUtils.isEmpty(rimborsoMissione.getAnticipoRicevuto())) {
            rimborsoMissione.setAnticipoRicevuto("N");
        }

        if (StringUtils.isEmpty(rimborsoMissione.getSpeseTerziRicevute())) {
            rimborsoMissione.setSpeseTerziRicevute("N");
        }

        if (StringUtils.isEmpty(rimborsoMissione.getRimborso0())) {
            rimborsoMissione.setRimborso0("N");
        }

        Integer anno = recuperoAnno(rimborsoMissione);

        DatiIstituto datiIstituto = datiIstitutoService.getDatiIstituto(rimborsoMissione.getUoSpesa(), rimborsoMissione.getAnno());

        if (datiIstituto == null) {
            throw new AwesomeException("Dati uo non presenti per il codice: " + rimborsoMissione.getUoSpesa());
        }

        bloccoInserimentoRimborsi(rimborsoMissione, datiIstituto);
        if (datiIstituto.getUoContrAmm() != null) {
            rimborsoMissione.setUoContrAmm(datiIstituto.getUoContrAmm());
        }

        rimborsoMissione.setNumero(datiIstitutoService.getNextPG(rimborsoMissione.getUoSpesa(), anno, Costanti.TIPO_RIMBORSO_MISSIONE));
        rimborsoMissione.setAnnoIniziale(rimborsoMissione.getAnno());
        rimborsoMissione.setNumeroIniziale(rimborsoMissione.getNumero());
        aggiornaValidazione(rimborsoMissione);

        rimborsoMissione.setStato(Costanti.STATO_INSERITO);
        rimborsoMissione.setStatoFlusso(Costanti.STATO_INSERITO);
        if (rimborsoMissione.getOrdineMissione() != null) {
            OrdineMissione ordineMissione = ordineMissioneRepository
                    .findById((Long) rimborsoMissione.getOrdineMissione().getId())
                    .orElseThrow(() -> new AwesomeException(
                            CodiciErrore.ERRGEN,
                            "L'ordine di missione con ID: " + rimborsoMissione.getOrdineMissione().getId() + " non esiste"
                    ));

            rimborsoMissione.setOrdineMissione(ordineMissione);

            if (!StringUtils.hasLength(rimborsoMissione.getPartenzaDa())) {
                rimborsoMissione.setPartenzaDa(ordineMissione.getPartenzaDa());
            }
        }
        if (StringUtils.isEmpty(rimborsoMissione.getMatricola()) && StringUtils.isEmpty(rimborsoMissione.getQualificaRich())) {
            Account account = accountService.loadAccountFromUsername(rimborsoMissione.getUid());
            if (account != null && account.getCodice_fiscale() != null) {
                TerzoPerCompensoJson terzoJson = terzoPerCompensoService.getTerzi(account.getCodice_fiscale(),
                        rimborsoMissione.getDataInizioMissione(), rimborsoMissione.getDataFineMissione());
                for (TerzoPerCompenso terzo : terzoJson.getElements()) {
                    rimborsoMissione.setQualificaRich(terzo.getDsTipoRapporto());
                    break;
                }
            }
        }
        rimborsoMissione.setToBeCreated();
    }

    private void bloccoInserimentoRimborsi(RimborsoMissione rimborsoMissione, DatiIstituto datiIstituto) {
        if (rimborsoMissione.isTrattamentoAlternativoMissione()) {
            if (datiIstituto.getDataBloccoInsRimborsiTam() != null && datiIstituto.getDataBloccoInsRimborsiTam().isBefore(rimborsoMissione.getDataInserimento())) {
                throw new AwesomeException("Inserimento rimborsi missione di tipo TAM bloccato. Non è possibile inserire nuovi rimborsi TAM per l'anno in corso.");
            }
        } else {
            if (datiIstituto.getDataBloccoInsRimborsi() != null && datiIstituto.getDataBloccoInsRimborsi().isBefore(rimborsoMissione.getDataInserimento())) {
                throw new AwesomeException("Inserimento rimborsi missione bloccato. Non è possibile inserire nuovi rimborsi per l'anno in corso.");
            }
        }
    }

    private OrdineMissioneAutoPropria getAutoPropriaOrdineMissione(RimborsoMissione rimborsoMissione) {

        if (rimborsoMissione.getOrdineMissione() == null) {
            return null;
        }

        OrdineMissione ordineMissione = ordineMissioneRepository
                .findById((Long) rimborsoMissione.getOrdineMissione().getId())
                .orElseThrow(() -> new AwesomeException(
                        CodiciErrore.ERRGEN,
                        "Ordine Missione non trovato per id " + rimborsoMissione.getOrdineMissione().getId()
                ));

        return ordineMissioneService.getAutoPropria(ordineMissione);
    }

    private Integer recuperoAnno(RimborsoMissione rimborsoMissione) {
        rimborsoMissione.setDataInserimento(LocalDate.now());
        return rimborsoMissione.getDataInserimento().getYear();
    }

    private void controlloDatiObbligatoriDaGUI(RimborsoMissione rimborsoMissione) {
        if (rimborsoMissione != null) {
            if (!StringUtils.isEmpty(rimborsoMissione.getMatricola())) {
                if (StringUtils.isEmpty(rimborsoMissione.getInquadramento()))
                    throw new AwesomeException(CodiciErrore.ERRGEN, "Non è stato possibile recuperare il valore dell'Inquadramento SIGLA. Verificare i dati");
            }
            if (StringUtils.isEmpty(rimborsoMissione.getCdsRich())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Cds Richiedente");
            } else if (StringUtils.isEmpty(rimborsoMissione.getCdsSpesa())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Cds Spesa");
            } else if (StringUtils.isEmpty(rimborsoMissione.getUoRich())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Uo Richiedente");
            } else if (StringUtils.isEmpty(rimborsoMissione.getUoSpesa())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Uo Spesa");
            } else if (StringUtils.isEmpty(rimborsoMissione.getCdrSpesa())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Cdr Spesa");
            } else if (StringUtils.isEmpty(rimborsoMissione.getDataInizioMissione())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Data Inizio Missione");
            } else if (StringUtils.isEmpty(rimborsoMissione.getDataFineMissione())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Data Fine Missione");
            } else if (StringUtils.isEmpty(rimborsoMissione.getDatoreLavoroRich())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Datore di Lavoro Richiedente");
            } else if (StringUtils.isEmpty(rimborsoMissione.getDestinazione())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Destinazione");
            } else if (StringUtils.isEmpty(rimborsoMissione.getOggetto())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Oggetto");
            } else if (StringUtils.isEmpty(rimborsoMissione.getTipoMissione())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Tipo Missione");
            } else if (StringUtils.isEmpty(rimborsoMissione.getModpag())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Modalità di Pagamento");
            } else if (StringUtils.isEmpty(rimborsoMissione.getPgBanca())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Dati Banca");
            } else if (Costanti.TIPO_PAGAMENTO_BONIFICO.equals(rimborsoMissione.getModpag()) && !StringUtils.hasLength(rimborsoMissione.getIban())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Codice IBAN");
            } else if (StringUtils.isEmpty(rimborsoMissione.getAnticipoRicevuto())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Anticipo Ricevuto");
            } else if (StringUtils.isEmpty(rimborsoMissione.getSpeseTerziRicevute())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Altri anticipi ricevuti");
            } else if (StringUtils.isEmpty(rimborsoMissione.getRimborso0())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Importo 0");
            }
            if (StringUtils.isEmpty(rimborsoMissione.getInquadramento())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, "Per la data della missione indicata non è stato possibile recuperare l'inquadramento.");
            } else if (StringUtils.isEmpty(rimborsoMissione.getPartenzaDa())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Partenza Da");
            }
            if (rimborsoMissione.isMissioneEstera()) {
                if (StringUtils.isEmpty(rimborsoMissione.getNazione()) || Costanti.NAZIONE_ITALIA_SIGLA.compareTo(rimborsoMissione.getNazione()) == 0) {
                    throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Nazione");
                }
                if (StringUtils.isEmpty(rimborsoMissione.getTrattamento())) {
                    throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Trattamento");
                }
                if (rimborsoMissione.isTrattamentoAlternativoMissione()) {
                    if (rimborsoMissione.getDataInizioEstero() == null) {
                        throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Data Imbarco di Partenza");
                    }
                    if (rimborsoMissione.getDataFineEstero() == null) {
                        throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Data Sbarco di Ritorno");
                    }
                }
            } else {
                if (rimborsoMissione.getDataInizioEstero() != null) {
                    rimborsoMissione.setDataInizioEstero(null);
                }
                if (rimborsoMissione.getDataFineEstero() != null) {
                    rimborsoMissione.setDataFineEstero(null);
                }
            }
            if (rimborsoMissione.isMissioneDipendente()) {
                if (StringUtils.isEmpty(rimborsoMissione.getComuneResidenzaRich())) {
                    throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Comune di Residenza del Richiedente");
                } else if (StringUtils.isEmpty(rimborsoMissione.getIndirizzoResidenzaRich())) {
                    throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Indirizzo di Residenza del Richiedente");
                }
            }
        }
    }

    private void aggiornaValidazione(RimborsoMissione rimborsoMissione) {
        if (accountService.isUserSpecialEnableToValidateOrder(securityService.getCurrentUserLogin(), rimborsoMissione.getUoSpesa())) {
            aggiornaValidazioneAmministrativa(rimborsoMissione);
            rimborsoMissione.setValidato("S");
        } else {
            if (!rimborsoMissione.isMissioneDaValidare()) {
                aggiornaValidazioneAmministrativa(rimborsoMissione);
            } else {
                rimborsoMissione.setValidato("N");
            }
        }
    }

    protected void aggiornaValidazioneAmministrativa(RimborsoMissione rimborsoMissione) {
        DatiIstituto datiIstituto = datiIstitutoService.getDatiIstituto(rimborsoMissione.getUoSpesa(), rimborsoMissione.getAnno());
        if (datiIstituto != null && datiIstituto.getUoContrAmm() != null) {
            if (accountService.isUserSpecialEnableToValidateOrder(securityService.getCurrentUserLogin(), datiIstituto.getUoContrAmm())) {
                rimborsoMissione.setValidaAmm("S");
            } else {
                if (Utility.nvl(rimborsoMissione.getValidaAmm(), "S").equals("N") && (!rimborsoMissione.isMissioneDaValidare() && !rimborsoMissione.isMissioneInserita())) {
                    throw new AwesomeException(CodiciErrore.ERRGEN, "Rimborso Missione al controllo amministrativo, conferma non possibile.");
                }
                rimborsoMissione.setValidaAmm("N");
            }
        } else {
            rimborsoMissione.setValidaAmm("S");
        }
    }

    private void validaCRUD(RimborsoMissione rimborsoMissione) {
        if (rimborsoMissione != null) {
            controlloCampiObbligatori(rimborsoMissione);
            controlloCongruenzaDatiInseriti(rimborsoMissione);
            controlloDatiFinanziari(rimborsoMissione);
        }
    }

    // l'impegno dell'ordine puo' essere provvisorio: per il rimborso deve essere stato reso definitivo in SIGLA
    private void controlloImpegnoDefinitivo(RimborsoMissione rimborsoMissione) {
        if (rimborsoMissione.getPgObbligazione() == null || rimborsoMissione.getCdCdsObbligazione() == null || rimborsoMissione.getEsercizioObbligazione() == null) {
            return;
        }
        if ("PROVVISORIO".equals(impegnoService.getStato(rimborsoMissione.getCdCdsObbligazione(), rimborsoMissione.getEsercizioObbligazione(),
                rimborsoMissione.getEsercizioOriginaleObbligazione(), rimborsoMissione.getPgObbligazione()))) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "L'impegno " + rimborsoMissione.getEsercizioOriginaleObbligazione() + "-" + rimborsoMissione.getPgObbligazione()
                    + " è ancora provvisorio: per il rimborso della missione deve essere reso definitivo in SIGLA.");
        }
    }

    private void controlloDatiFinanziari(RimborsoMissione rimborsoMissione) {
        LocalDate data = LocalDate.now();
        int anno = data.getYear();

        UnitaOrganizzativa uo = unitaOrganizzativaService.loadUo(rimborsoMissione.getUoSpesa(), rimborsoMissione.getCdsSpesa(), anno);
        if (uo == null) {
            throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.DATI_INCONGRUENTI + ": La UO " + rimborsoMissione.getUoSpesa() + " non è corretta rispetto al CDS " + rimborsoMissione.getCdsSpesa());
        }
        if (!StringUtils.isEmpty(rimborsoMissione.getCdrSpesa())) {
            Cdr cdr = cdrService.loadCdr(rimborsoMissione.getCdrSpesa(), rimborsoMissione.getUoSpesa());
            if (cdr == null) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.DATI_INCONGRUENTI + ": Il CDR " + rimborsoMissione.getCdrSpesa() + " non è corretto rispetto alla UO " + rimborsoMissione.getUoSpesa());
            }
        }
        if (!StringUtils.isEmpty(rimborsoMissione.getPgProgetto())) {
            Progetto progetto = progettoService.loadModulo(rimborsoMissione.getPgProgetto(), anno, rimborsoMissione.getUoSpesa());
            if (progetto == null) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.DATI_INCONGRUENTI + ": Il modulo indicato non è corretto rispetto alla UO " + rimborsoMissione.getUoSpesa());
            }
        }
        if (!StringUtils.isEmpty(rimborsoMissione.getGae())) {
            if (StringUtils.isEmpty(rimborsoMissione.getCdrSpesa())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, "Non è possibile indicare la GAE senza il centro di responsabilità");
            }
            Gae gae = gaeService.loadGae(rimborsoMissione);
            if (gae == null) {
                throw new AwesomeException(CodiciErrore.ERRGEN, "La GAE " + rimborsoMissione.getGae() + " indicata non esiste");
            } else {
                boolean progettoCdrIndicato = false;
                if (!StringUtils.isEmpty(rimborsoMissione.getPgProgetto()) && !StringUtils.isEmpty(gae.getPg_progetto())) {
                    progettoCdrIndicato = true;
                    if (gae.getPg_progetto().compareTo(rimborsoMissione.getPgProgetto()) != 0) {
                        throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.DATI_INCONGRUENTI + ": La GAE indicata " + rimborsoMissione.getGae() + " non corrisponde al progetto indicato.");
                    }
                }
                if (!StringUtils.isEmpty(rimborsoMissione.getCdrSpesa())) {
                    progettoCdrIndicato = true;
                    if (!gae.getCd_centro_responsabilita().equals(rimborsoMissione.getCdrSpesa())) {
                        throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.DATI_INCONGRUENTI + ": La GAE indicata " + rimborsoMissione.getGae() + " non corrisponde con il CDR " + rimborsoMissione.getCdrSpesa() + " indicato.");
                    }
                }
                if (!progettoCdrIndicato) {
                    throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.DATI_INCONGRUENTI + ": Non è possibile indicare solo La GAE senza il modulo o il CDR.");
                }
            }
        }

//inizio e fine modifiche multimpegni		if (rimborsoMissione.isToBeCreated()){
        if (!StringUtils.isEmpty(rimborsoMissione.getPgObbligazione())) {
            if (StringUtils.isEmpty(rimborsoMissione.getEsercizioOriginaleObbligazione())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, "Oltre al numero dell'impegno è necessario indicare anche l'anno dell'impegno");
            }
            if (!StringUtils.isEmpty(rimborsoMissione.getGae())) {
                ImpegnoGae impegnoGae = impegnoGaeService.loadImpegno(rimborsoMissione);
                if (impegnoGae == null) {
                    throw new AwesomeException(CodiciErrore.ERRGEN, "L'impegno indicato " + rimborsoMissione.getEsercizioOriginaleObbligazione() + "-" + rimborsoMissione.getPgObbligazione() + " non corrisponde con la GAE " + rimborsoMissione.getGae() + " indicata oppure non esiste");
                } else {
                    if (!StringUtils.isEmpty(rimborsoMissione.getVoce())) {
                        if (!impegnoGae.getCdElementoVoce().equals(rimborsoMissione.getVoce())) {
                            throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.DATI_INCONGRUENTI + ": L'impegno indicato " + rimborsoMissione.getEsercizioOriginaleObbligazione() + "-" + rimborsoMissione.getPgObbligazione() + " non corrisponde con la voce di Bilancio indicata." + rimborsoMissione.getVoce());
                        }
// inizio modifiche multimpegni
                    } else {
                        rimborsoMissione.setVoce(impegnoGae.getCdElementoVoce());
// fine modifiche multimpegni
                    }
                    rimborsoMissione.setCdCdsObbligazione(impegnoGae.getCdCds());
                    rimborsoMissione.setEsercizioObbligazione(impegnoGae.getEsercizio());
                }
            } else {
                Impegno impegno = impegnoService.loadImpegno(rimborsoMissione);
                if (impegno == null) {
                    throw new AwesomeException(CodiciErrore.ERRGEN, "L'impegno indicato " + rimborsoMissione.getEsercizioOriginaleObbligazione() + "-" + rimborsoMissione.getPgObbligazione() + " non esiste");
                } else {
                    if (!StringUtils.isEmpty(rimborsoMissione.getVoce())) {
                        if (!impegno.getCdElementoVoce().equals(rimborsoMissione.getVoce())) {
                            throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.DATI_INCONGRUENTI + ": L'impegno indicato " + rimborsoMissione.getEsercizioOriginaleObbligazione() + "-" + rimborsoMissione.getPgObbligazione() + " non corrisponde con la voce di Bilancio indicata." + rimborsoMissione.getVoce());
                        }
                    }
                    rimborsoMissione.setCdCdsObbligazione(impegno.getCdCds());
                    rimborsoMissione.setEsercizioObbligazione(impegno.getEsercizio());
                }
            }
        } else {
            //			if (!StringUtils.isEmpty(rimborsoMissione.getEsercizioOriginaleObbligazione())){
            //				throw new AwesomeException(CodiciErrore.ERRGEN, "Oltre all'anno dell'impegno è necessario indicare anche il numero dell'impegno");
            //			}
            rimborsoMissione.setCdCdsObbligazione(null);
            rimborsoMissione.setEsercizioObbligazione(null);
        }
//inizio modifiche multimpegni		} else {
//			List<RimborsoImpegni> lista = rimborsoImpegniService.getRimborsoImpegni(new Long(rimborsoMissione.getId().toString()));
//			if (lista != null && !lista.isEmpty()){
//				for (RimborsoImpegni rimborsoImpegni : lista){
//					if (!StringUtils.isEmpty(rimborsoMissione.getGae())){
//						ImpegnoGae impegnoGae = impegnoGaeService.loadImpegno(rimborsoMissione.getCdsSpesa(), rimborsoMissione.getUoSpesa(), rimborsoImpegni.getEsercizioOriginaleObbligazione(), rimborsoImpegni.getPgObbligazione(), rimborsoMissione.getGae());
//						if (impegnoGae == null){
//							throw new AwesomeException(CodiciErrore.ERRGEN, "L'impegno indicato "+ rimborsoImpegni.getEsercizioOriginaleObbligazione() + "-" + rimborsoImpegni.getPgObbligazione() +" non corrisponde con la GAE "+ rimborsoMissione.getGae());
//						} else {
//							if (!StringUtils.isEmpty(rimborsoMissione.getVoce())){
//								if (!impegnoGae.getCdElementoVoce().equals(rimborsoMissione.getVoce())){
//									throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.DATI_INCONGRUENTI+": L'impegno indicato "+rimborsoImpegni.getEsercizioOriginaleObbligazione() + "-" + rimborsoImpegni.getPgObbligazione() +" non corrisponde con la voce di Bilancio indicata."+rimborsoMissione.getVoce());
//								}
//							}
//						}
//					} else {
//						Impegno impegno = impegnoService.loadImpegno(rimborsoMissione.getCdsSpesa(), rimborsoMissione.getUoSpesa(), rimborsoImpegni.getEsercizioOriginaleObbligazione(), rimborsoImpegni.getPgObbligazione());
//						if (impegno == null){
//							throw new AwesomeException(CodiciErrore.ERRGEN, "L'impegno indicato "+ rimborsoImpegni.getEsercizioOriginaleObbligazione() + "-" + rimborsoImpegni.getPgObbligazione() +" non esiste");
//						} else {
//							if (!StringUtils.isEmpty(rimborsoMissione.getVoce())){
//								if (!impegno.getCdElementoVoce().equals(rimborsoMissione.getVoce())){
//									throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.DATI_INCONGRUENTI+": L'impegno indicato "+rimborsoImpegni.getEsercizioOriginaleObbligazione() + "-" + rimborsoImpegni.getPgObbligazione() +" non corrisponde con la voce di Bilancio indicata."+rimborsoMissione.getVoce());
//								}
//							}
//						}
//					}
//				}
//			}
//fine modifiche multimpegni		}
        if (rimborsoMissione.getOrdineMissione() != null) {
            OrdineMissione ordineMissione = ordineMissioneRepository.findById((Long) rimborsoMissione.getOrdineMissione().getId())
                    .orElseThrow(() -> new AwesomeException(
                            CodiciErrore.ERRGEN,
                            "Ordine Missione non trovato per id " + rimborsoMissione.getOrdineMissione().getId()
                    ));
            if (ordineMissione != null) {
                StringBuilder buffer = new StringBuilder();
                aggiungiDifferenzaOrdineRimborsoDatiFin(rimborsoMissione, buffer, ordineMissione);
                if (buffer.length() > 0 && StringUtils.isEmpty(rimborsoMissione.getNote())) {
                    throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.DATI_INCONGRUENTI + ": Se si cambiano i dati finanziari è necessario indicarne nel campo Note il motivo.");
                }
            }
        }
    }

    private void controlloCongruenzaDatiInseriti(RimborsoMissione rimborsoMissione) {
        if (rimborsoMissione.getDataFineMissione().isBefore(rimborsoMissione.getDataInizioMissione())) {
            throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.ERR_DATE_INCONGRUENTI + ": La data di fine missione non può essere precedente alla data di inizio missione");
        }
        if (DateUtils.getDateAsString(rimborsoMissione.getDataFineMissione(), DateUtils.PATTERN_DATETIME_NO_SEC).equals(DateUtils.getDateAsString(rimborsoMissione.getDataInizioMissione(), DateUtils.PATTERN_DATETIME_NO_SEC))) {
            throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.ERR_DATE_INCONGRUENTI + ": Le date di inizio e fine missione non possono essere uguali");
        }
        if (!StringUtils.isEmpty(rimborsoMissione.getNoteUtilizzoTaxiNoleggio())) {
            //if (rimborsoMissione.getUtilizzoTaxi().equals("N") && rimborsoMissione.getUtilizzoAutoNoleggio().equals("N") /*&& rimborsoMissione.getUtilizzoAutoServizio().equals("N")*/ && rimborsoMissione.getPersonaleAlSeguito().equals("N")) {
            if (rimborsoMissione.getUtilizzoTaxi().equals("N")) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.DATI_INCONGRUENTI + ": Non è possibile indicare le note all'utilizzo del Taxi se non si è scelto il suo utilizzo");
            }
        }
        if (Utility.nvl(rimborsoMissione.getOrdineMissione().getUtilizzoTaxi()).equals("N")) {
            if ((Utility.nvl(rimborsoMissione.getUtilizzoTaxi()).equals("S") || /*Utility.nvl(rimborsoMissione.getUtilizzoAutoServizio()).equals("S") ||*/ Utility.nvl(rimborsoMissione.getPersonaleAlSeguito()).equals("S")) && StringUtils.isEmpty(rimborsoMissione.getNoteUtilizzoTaxiNoleggio())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.DATI_INCONGRUENTI + ": E' obbligatorio indicare le note del Taxi se si è scelto il suo utilizzo");
            }
        }

        if (rimborsoMissione.isMissioneEstera() && rimborsoMissione.isTrattamentoAlternativoMissione()) {
            if (rimborsoMissione.isAssociato()) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.DATI_INCONGRUENTI + ": Per gli associati non è previsto il trattamento alternativo di missione.");
            }

            if (rimborsoMissione.getDataInizioEstero().isBefore(rimborsoMissione.getDataInizioMissione())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.ERR_DATE_INCONGRUENTI + ": La Data Imbarco di Partenza non può essere precedente alla data di inizio missione");
            }
            if (rimborsoMissione.getDataFineMissione().isBefore(rimborsoMissione.getDataFineEstero())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.ERR_DATE_INCONGRUENTI + ": La Data Sbarco di Ritorno non può essere successiva alla data di fine missione");
            }
            if (rimborsoMissione.getDataFineEstero().isBefore(rimborsoMissione.getDataInizioEstero())) {
                throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.ERR_DATE_INCONGRUENTI + ": La Data Sbarco di Ritorno non può essere precedente alla Data Imbarco di Partenza ");
            }
        }
        if ((!StringUtils.isEmpty(rimborsoMissione.getAnticipoImporto()) || Utility.nvl(rimborsoMissione.getAnticipoRicevuto()).equals("S") ||
                !StringUtils.isEmpty(rimborsoMissione.getAnticipoAnnoMandato()) || !StringUtils.isEmpty(rimborsoMissione.getAnticipoNumeroMandato())) &&
                (StringUtils.isEmpty(rimborsoMissione.getAnticipoImporto()) || Utility.nvl(rimborsoMissione.getAnticipoRicevuto(), "N").equals("N") ||
                        StringUtils.isEmpty(rimborsoMissione.getAnticipoAnnoMandato()) || StringUtils.isEmpty(rimborsoMissione.getAnticipoNumeroMandato()))) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "E' necessario indicare tutti i campi dell'anticipo ricevuto e del mandato, oppure nessuno.");
        }
        if (StringUtils.isEmpty(rimborsoMissione.getIdFlusso()) && rimborsoMissione.isStatoInviatoAlFlusso()) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Non è possibile avere lo stato Inviato al flusso e non avere l'ID del flusso");
        }
        if (!rimborsoMissione.isMissioneEstera()) {
            rimborsoMissione.setNazione(Long.valueOf("1"));
        }
        if (!StringUtils.hasLength(rimborsoMissione.getMatricola())) {
            rimborsoMissione.setMatricola(null);
        }
        OrdineMissione ordine = rimborsoMissione.getOrdineMissione();
        if (ordine != null) {
            if (ordine.getCdsRich() != null) {
                OrdineMissione finalOrdine = ordine;
                ordine = ordineMissioneRepository.findById((Long) ordine.getId()).orElseThrow(() -> new AwesomeException(CodiciErrore.ERRGEN,
                        "Ordine Missione non trovato per id " + finalOrdine.getId()
                ));
            }
            if (rimborsoMissione.isTrattamentoAlternativoMissione()) {
                RimborsoMissioneFilter filter = new RimborsoMissioneFilter();
                filter.setIdOrdineMissione(Long.valueOf(ordine.getId().toString()));
                List<RimborsoMissione> rimborsi = getRimborsiMissione(filter, false);
                if (rimborsi != null && !rimborsi.isEmpty()) {
                    for (RimborsoMissione rimb : rimborsi) {
                        if (rimb.isTrattamentoAlternativoMissione()) {
                            if (rimborsoMissione.getId() == null || rimb.getId().toString().compareTo(rimborsoMissione.getId().toString()) != 0) {
                                throw new AwesomeException(CodiciErrore.ERRGEN, "E' stato già inserito un rimborso missione con la richiesta di trattamento alternativo di missione. Cambiare il trattamento.");
                            }
                        }
                    }
                }
                long oreDifferenza = ChronoUnit.HOURS.between(rimborsoMissione.getDataInizioMissione().truncatedTo(ChronoUnit.MINUTES), rimborsoMissione.getDataFineMissione().truncatedTo(ChronoUnit.MINUTES));
                if (oreDifferenza < 24) {
                    throw new AwesomeException(CodiciErrore.ERRGEN, "Per il trattamento alternativo di missione è necessario avere una durata non inferiore a 24 ore.");
                }
            }
            if (Utility.nvl(ordine.getPresidente(), "N").equals("S")) {
                if (!Utility.nvl(rimborsoMissione.getPresidente(), "N").equals("S")) {
                    throw new AwesomeException(CodiciErrore.ERRGEN, "L'ordine di missione è per la presidenza, quindi anche il rimborso missione deve essere per la presidenza.");
                }
            }
        }
    }

    private void controlloCampiObbligatori(RimborsoMissione rimborsoMissione) {
        if (!rimborsoMissione.isToBeCreated()) {
            controlloDatiObbligatoriDaGUI(rimborsoMissione);
            DatiIstituto datiIstituto = datiIstitutoService.getDatiIstituto(rimborsoMissione.getUoSpesa(), rimborsoMissione.getAnno());
            bloccoInserimentoRimborsi(rimborsoMissione, datiIstituto);
        }
        if (rimborsoMissione.getCdTerzoSigla() == null) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Non è stato recuperato il codice terzo SIGLA, verificare il rimborso.");
        }
        if (StringUtils.isEmpty(rimborsoMissione.getAnno())) {
            throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Anno");
        } else if (StringUtils.isEmpty(rimborsoMissione.getUid())) {
            throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Utente");
        } else if (StringUtils.isEmpty(rimborsoMissione.getUtilizzoTaxi())) {
            throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Utilizzo del Taxi");
        } else if (StringUtils.isEmpty(rimborsoMissione.getUtilizzoAutoServizio())) {
            throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Utilizzo dell'auto di servizio");
        } else if (StringUtils.isEmpty(rimborsoMissione.getPersonaleAlSeguito())) {
            throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Personale al seguito");
        } else if (StringUtils.isEmpty(rimborsoMissione.getUtilizzoAutoNoleggio())) {
            throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Utilizzo auto a noleggio");
        } else if (StringUtils.isEmpty(rimborsoMissione.getStato())) {
            throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Stato");
        } else if (StringUtils.isEmpty(rimborsoMissione.getValidato())) {
            throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Validato");
        } else if (StringUtils.isEmpty(rimborsoMissione.getNumero())) {
            throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": Numero");
        }
    }

    public Map<String, byte[]> printRimborsoMissione(Long idMissione) throws AwesomeException, AwesomeException {
        RimborsoMissione rimborsoMissione = getRimborsoMissione(idMissione, true);
        byte[] printRimborsoMissione = null;
        String fileName = null;
        if ((rimborsoMissione.isStatoInviatoAlFlusso() && !rimborsoMissione.isMissioneInserita() && !rimborsoMissione.isMissioneDaValidare()) || (rimborsoMissione.isStatoFlussoApprovato())) {
            return cmisRimborsoMissioneService.getFileRimborsoMissione(rimborsoMissione);
        } else {
            return stampaRimborso(rimborsoMissione);
        }
    }

    public Map<String, byte[]> stampaRimborso(RimborsoMissione rimborsoMissione) {
        byte[] printRimborsoMissione;
        String fileName;
        retrieveDetails(rimborsoMissione);
        if (assenzaDettagli(rimborsoMissione, false) && (Utility.nvl(rimborsoMissione.getRimborso0(), "N").equals("N"))) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Non è possibile stampare un rimborso missione senza aver indicato nessun dettaglio di spesa.");
        }
        if (!assenzaDettagli(rimborsoMissione, false) && (Utility.nvl(rimborsoMissione.getRimborso0(), "N").equals("S"))) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Non è possibile stampare un rimborso missione con dettagli e ad importo 0.");
        }
        fileName = "RimborsoMissione" + rimborsoMissione.getId() + ".pdf";
        printRimborsoMissione = printRimborsoMissioneService.printRimborsoMissione(rimborsoMissione, securityService.getCurrentUserLogin());
        if (rimborsoMissione.isMissioneInserita()) {
            cmisRimborsoMissioneService.salvaStampaRimborsoMissioneSuCMIS(printRimborsoMissione, rimborsoMissione);
        }
        Map<String, byte[]> map = new HashMap<String, byte[]>();
        map.put(fileName, printRimborsoMissione);
        return map;
    }

    public List<CMISFileAttachment> getAttachments(Long idRimborsoMissione) throws AwesomeException {

        if (idRimborsoMissione == null) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Id Rimborso Missione non può essere null");
        }
        RimborsoMissione rimborsoMissione = rimborsoMissioneRepository.findById(idRimborsoMissione)
                .orElseThrow(() -> new AwesomeException(
                        CodiciErrore.ERRGEN,
                        "Rimborso Missione non trovato per id " + idRimborsoMissione
                ));
        if (!isUserEnabledToViewMissione(rimborsoMissione)) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Non autorizzato a visualizzare la missione.");
        }
        return cmisRimborsoMissioneService.getAttachmentsRimborsoMissione(
                rimborsoMissione,
                idRimborsoMissione
        );
    }

    public CMISFileAttachment uploadAllegato(Long idRimborsoMissione,
                                             InputStream inputStream,
                                             String name,
                                             MimeTypes mimeTypes)
            throws AwesomeException {

        if (idRimborsoMissione == null) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Id Rimborso Missione non può essere null");
        }

        RimborsoMissione rimborsoMissione = rimborsoMissioneRepository.findById(idRimborsoMissione)
                .orElseThrow(() -> new AwesomeException(
                        CodiciErrore.ERRGEN,
                        "Rimborso Missione non trovato per id " + idRimborsoMissione
                ));

        if (!isUserEnabledToViewMissione(rimborsoMissione)) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Non autorizzato a modificare la missione.");
        }

        return cmisRimborsoMissioneService.uploadAttachmentRimborsoMissione(
                rimborsoMissione,
                idRimborsoMissione,
                inputStream,
                name,
                mimeTypes
        );
    }


    public String getDifferenzeRimborsoOrdine(RimborsoMissione rimborso) throws AwesomeException {
        StringBuilder buffer = new StringBuilder();
        OrdineMissione ordine = rimborso.getOrdineMissione();
        if (ordine.getCdsRich() != null) {
            if (ordine.getCdsRich() != null) {
                OrdineMissione finalOrdine = ordine;
                ordine = ordineMissioneRepository.findById((Long) ordine.getId())
                        .orElseThrow(() -> new AwesomeException(
                                CodiciErrore.ERRGEN,
                                "Ordine Missione non trovato per id " + finalOrdine.getId()
                        ));
            }
        }
        if (isDiverso(rimborso.getCdsCompetenza(), ordine.getCdsCompetenza())) {
            aggiungiDifferenza(buffer, "CDS Competenza. ", null);
        }
        if (isDiverso(rimborso.getUoCompetenza(), ordine.getUoCompetenza())) {
            aggiungiDifferenza(buffer, "UO Competenza. ", null);
        }
        if (isDiverso(rimborso.getOggetto(), ordine.getOggetto())) {
            aggiungiDifferenza(buffer, "Oggetto. ", null);
        }
        if (isDiverso(rimborso.getDestinazione(), ordine.getDestinazione())) {
            aggiungiDifferenza(buffer, "Destinazione. ", null);
        }
        if (isDiverso(rimborso.getTipoMissione(), ordine.getTipoMissione())) {
            aggiungiDifferenza(buffer, "Tipo Missione. ", null);
        }
        if (isDiverso(rimborso.getNazione(), ordine.getNazione())) {
            Nazione nazione;
            try {
                nazione = nazioneService.loadNazione(rimborso.getNazione());
                if (nazione != null) {
                    aggiungiDifferenza(buffer, "Nazione. ", null);
                }
            } catch (Exception e) {
                throw new AwesomeException("Errore durante il recupero dei dati della Nazione", e);
            }
        }
        if (isDiverso(rimborso.getTrattamento(), ordine.getTrattamento())) {
            aggiungiDifferenza(buffer, "Trattamento. ", null);
        }
        if (isDiverso(rimborso.getUtilizzoTaxi(), ordine.getUtilizzoTaxi())) {
            aggiungiDifferenza(buffer, "Utilizzo Taxi. ", null);
        }
        /*if (isDiverso(rimborso.getUtilizzoAutoServizio(), ordine.getUtilizzoAutoServizio())) {
            aggiungiDifferenza(buffer, "Utilizzo Auto Servizio. ", null);
        }
        if (isDiverso(rimborso.getPersonaleAlSeguito(), ordine.getPersonaleAlSeguito())) {
            aggiungiDifferenza(buffer, "Personale Al Seguito. ", null);
        }*/
        if (isDiverso(rimborso.getUtilizzoAutoNoleggio(), ordine.getUtilizzoAutoNoleggio())) {
            aggiungiDifferenza(buffer, "Utilizzo Auto Noleggio. ", null);
        }
        if (isDiverso(rimborso.getNoteUtilizzoTaxiNoleggio(), ordine.getNoteUtilizzoTaxiNoleggio())) {
            aggiungiDifferenza(buffer, "Note Utilizzo Taxi-Noleggio. ", null);
        }
        if (isDiverso(rimborso.getDataInizioMissione(), ordine.getDataInizioMissione())) {
            aggiungiDifferenza(buffer, "Data Inizio Missione. ", null);
        }
        if (isDiverso(rimborso.getDataFineMissione(), ordine.getDataFineMissione())) {
            aggiungiDifferenza(buffer, "Data Fine Missione. ", null);
        }

        aggiungiDifferenzaOrdineRimborsoDatiFin(rimborso, buffer, ordine);
        try {
            OrdineMissioneAnticipo anticipo = ordineMissioneService.getAnticipo(ordine);
            String anticipoOrdine = "N";
            BigDecimal importoAnticipoOrdine = BigDecimal.ZERO;
            if (anticipo != null) {
                anticipoOrdine = "S";
                importoAnticipoOrdine = anticipo.getImporto();
            }

            if (isDiverso(Utility.nvl(rimborso.getAnticipoRicevuto(), "N"), anticipoOrdine)) {
                if (anticipoOrdine.equals("S")) {
                    aggiungiDifferenza(buffer, "Anticipo: ", "Autorizzato in fase d'ordine ma non indicato in fase di rimborso. ");
                } else {
                    aggiungiDifferenza(buffer, "Anticipo: ", "Non autorizzato in fase d'ordine. ");
                }
            }
            if (isDiverso(Utility.nvl(rimborso.getAnticipoImporto()), importoAnticipoOrdine)) {
                if (rimborso.getAnticipoImporto() != null) {
                    aggiungiDifferenza(buffer, "Importo Anticipo. ", null);
                } else {
                    aggiungiDifferenza(buffer, "Importo Anticipo. ", "Non valorizzato");
                }
            }
        } catch (AwesomeException e) {
            throw new AwesomeException("Errore durante il recupero dei dati dell'anticipo", e);
        }
        try {
            OrdineMissioneAutoPropria autoPropria = ordineMissioneService.getAutoPropria(ordine);
            String autoPropriaOrdine = "N";
            String autoPropriaRimborso = "N";
//            if (autoPropria != null && Utility.nvl(autoPropria.getUtilizzoMotiviIspettivi(), "N").equals("S")) {
//                autoPropriaOrdine = "S";
//            }
            if (autoPropria != null) {
                if (!Utility.nvl(autoPropria.getUtilizzoMotiviIspettivi(), "N").equals("S") || !Utility.nvl(autoPropria.getUtilizzoMotiviSediDisagiate(), "N").equals("S")) {
                    autoPropriaOrdine = "S";
                }
            }


            if (rimborso.getRimborsoMissioneDettagli() != null && !rimborso.getRimborsoMissioneDettagli().isEmpty()) {
                for (RimborsoMissioneDettagli dettaglio : rimborso.getRimborsoMissioneDettagli()) {
                    if (dettaglio.isDettaglioIndennitaKm()) {
                        autoPropriaRimborso = "S";
                    }
                }
            }

            if (isDiverso(autoPropriaRimborso, autoPropriaOrdine)) {
                if (autoPropriaRimborso.equals("S")) {
                    aggiungiDifferenza(buffer, "Rimborso KM: ", "Non autorizzato in fase d'ordine");
                } else {
                    aggiungiDifferenza(buffer, "Rimborso KM: ", "Autorizzato in fase d'ordine ma non utilizzato in fase di rimborso");
                }
            }
        } catch (AwesomeException e) {
            throw new AwesomeException("Errore durante il recupero dei dati dell'auto propria", e);
        }
        return buffer.toString();
    }

    private void aggiungiDifferenzaOrdineRimborsoDatiFin(RimborsoMissione rimborso, StringBuilder buffer,
                                                         OrdineMissione ordine) {
        LocalDate data = LocalDate.now();
        int anno = data.getYear();

        if (isDiverso(rimborso.getUoSpesa(), ordine.getUoSpesa())) {
            aggiungiDifferenza(buffer, "UO Spesa. ", null);
        }
        if (isDiverso(rimborso.getCdrSpesa(), ordine.getCdrSpesa())) {
            aggiungiDifferenza(buffer, "CDR Spesa. ", null);
        }
        if (isDiverso(rimborso.getVoce(), ordine.getVoce())) {
            aggiungiDifferenza(buffer, "Voce. ", null);
        }
        if (isDiverso(rimborso.getGae(), ordine.getGae())) {
            aggiungiDifferenza(buffer, "GAE. ", null);
        }
        if (isDiverso(rimborso.getPgProgetto(), ordine.getPgProgetto())) {
            Progetto progetto = progettoService.loadModulo(rimborso.getPgProgetto(), anno, rimborso.getUoSpesa());
            if (progetto != null) {
                aggiungiDifferenza(buffer, "Progetto. ", null);
            }
        }

        if (rimborso.isToBeCreated()) {
            if (isDiverso(rimborso.getEsercizioOriginaleObbligazione(), ordine.getEsercizioOriginaleObbligazione())) {
                aggiungiDifferenza(buffer, "Anno Impegno. ", null);
            }
            if (isDiverso(rimborso.getPgObbligazione(), ordine.getPgObbligazione())) {
                aggiungiDifferenza(buffer, "Numero Impegno. ", null);
            }
        } else {
            List<RimborsoImpegni> lista = rimborsoImpegniService.getRimborsoImpegni(Long.valueOf(rimborso.getId().toString()));
            if (lista != null && !lista.isEmpty()) {
                for (RimborsoImpegni rimborsoImpegni : lista) {
                    if (isDiverso(rimborsoImpegni.getEsercizioOriginaleObbligazione(), ordine.getEsercizioOriginaleObbligazione())) {
                        aggiungiDifferenza(buffer, "Anno Impegno. ", null);
                    }
                    if (isDiverso(rimborsoImpegni.getPgObbligazione(), ordine.getPgObbligazione())) {
                        aggiungiDifferenza(buffer, "Numero Impegno. ", null);
                    }
                }
            }
        }
    }

    private Boolean isDiverso(Object obj1, Object obj2) {
        if (obj1 == null && obj2 == null) {
            return false;
        } else if (obj1 == null || obj2 == null) {
            return true;
        }
        if (obj1 instanceof String) {
            String str1 = (String) obj1;
            String str2 = (String) obj2;
            return !str1.equals(str2);
        } else if (obj1 instanceof ZonedDateTime) {
            ZonedDateTime zd1 = (ZonedDateTime) obj1;
            ZonedDateTime zd2 = (ZonedDateTime) obj2;
            String str1 = DateUtils.getDateAsString(zd1, DateUtils.PATTERN_DATETIME_FOR_DOCUMENTALE);
            String str2 = DateUtils.getDateAsString(zd2, DateUtils.PATTERN_DATETIME_FOR_DOCUMENTALE);
            return !str1.equals(str2);
        } else if (obj1 instanceof LocalDate) {
            LocalDate str1 = (LocalDate) obj1;
            LocalDate str2 = (LocalDate) obj2;
            return !str1.isEqual(str2);
        } else if (obj1 instanceof Long) {
            Long str1 = (Long) obj1;
            Long str2 = (Long) obj2;
            return str1.compareTo(str2) != 0;
        } else if (obj1 instanceof Integer) {
            Integer str1 = (Integer) obj1;
            Integer str2 = (Integer) obj2;
            return str1.compareTo(str2) != 0;
        }
        return false;
    }

    private StringBuilder aggiungiDifferenza(StringBuilder buffer, String label, String value) {
        if (buffer.length() > 0) {
            buffer.append(" - ");
        }
        buffer.append(label + Utility.nvl(value));
        return buffer;
    }

    public Boolean isMissioneComunicabileSigla(RimborsoMissione rimborsoMissione) {
        if (rimborsoMissione.isMissioneDaComunicareSigla()) {
            LocalDate data = LocalDate.now();
            if (data.getYear() == rimborsoMissione.getAnno()) {
                DatiIstituto dati = datiIstitutoService.getDatiIstituto(rimborsoMissione.getUoSpesa(), rimborsoMissione.getAnno());
                if (dati == null) {
                    return false;
                }
                if (rimborsoMissione.isTrattamentoAlternativoMissione()) {
                    if (dati.getDataBloccoRimborsiTam() != null) {
                        if (dati.getDataBloccoRimborsiTam().isBefore(data)) {
                            ribaltaMissione(rimborsoMissione, data.getYear() + 1);
                            return false;
                        }
                    }
                }
                if (dati.getDataBloccoRimborsi() != null) {
                    if (dati.getDataBloccoRimborsi().isBefore(data)) {
                        ribaltaMissione(rimborsoMissione, data.getYear() + 1);
                        return false;
                    }
                    return true;
                } else {
                    return true;
                }
            } else {
                return false;
            }
        }
        return false;
    }

    protected void ribaltaMissione(RimborsoMissione rimborsoMissione, Integer anno) {

        retrieveDetails(rimborsoMissione);

        if (rimborsoMissione.isTrattamentoAlternativoMissione()
                || rimborsoMissione.getTotaleRimborsoSenzaSpeseAnticipate()
                .compareTo(BigDecimal.ZERO) > 0) {

            rimborsoMissione.setAnno(anno);

            rimborsoMissione.setNumero(
                    datiIstitutoService.getNextPG(
                            rimborsoMissione.getUoSpesa(),
                            rimborsoMissione.getAnno(),
                            Costanti.TIPO_RIMBORSO_MISSIONE
                    )
            );

            rimborsoMissione.setToBeUpdated();

            rimborsoMissioneRepository.save(rimborsoMissione);
        }
    }

    public void gestioneCancellazioneAllegati(String idNodo, Long idRimborsoMissione) throws AwesomeException {
        if (idRimborsoMissione == null) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Id Rimborso Missione non può essere null");
        }

        // Recupero RimborsoMissione o lancio eccezione se non trovato
        RimborsoMissione rimborsoMissione = rimborsoMissioneRepository.findById(idRimborsoMissione)
                .orElseThrow(() -> new AwesomeException(
                        CodiciErrore.ERRGEN,
                        "Rimborso Missione non trovato per id " + idRimborsoMissione
                ));

        // Controllo se l'allegato può essere modificato
        controlloAllegatoDettaglioModificabile(rimborsoMissione);

        // Decisione su cancellazione tramite CMIS
        if (isUserEnabledToViewMissione(rimborsoMissione) && StringUtils.hasLength(rimborsoMissione.getIdFlusso())) {
            StorageObject storage = cmisRimborsoMissioneService.recuperoFolderRimborsoMissione(rimborsoMissione);
            missioniCMISService.eliminaFilePresenteNelFlusso(idNodo, storage);
        } else {
            missioniCMISService.deleteNode(idNodo);
        }
    }

    public void controlloAllegatoDettaglioModificabile(RimborsoMissione rimborso) {
        DatiIstituto dati = datiIstitutoService.getDatiIstituto(rimborso.getUoSpesa(), rimborso.getAnno());
        Boolean controlloEsistenzaAllegati = Utility.nvl(dati.getObbligoAllegatiValidazione(), "S").equals("S") || !rimborso.isMissioneDaValidare();
        if (controlloEsistenzaAllegati) {
            controlloOperazioniCRUDDaGui(rimborso);
        }
    }

    public void popolaCoda(String id) {
        rimborsoMissioneRepository.findById(Long.valueOf(id)).ifPresent(this::popolaCoda);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public RimborsoMissione aggiornaRimborsoMissione(RimborsoMissione rimborso, FlowResult flowResult) {
        if (rimborso == null) return null;
        try {
            RimborsoMissione rimborsoDb = rimborsoMissioneRepository.findById((Long) rimborso.getId())
                    .orElse(rimborso);

            if (rimborsoDb.isStatoFlussoApprovato()) {
                log.debug("Rimborso {} già DEFINITIVO. Skip.", rimborsoDb.getId());
                return null;
            }

            if (rimborsoDb.isStatoInviatoAlFlusso() && rimborsoDb.isMissioneConfermata() && !rimborsoDb.isMissioneDaValidare()) {
                switch (flowResult.getStato()) {
                    case FlowResult.ESITO_FLUSSO_FIRMATO:
                        RimborsoMissione rimb = aggiornaRimborsoMissioneFirmato(rimborsoDb);
                        return isMissioneComunicabileSigla(rimb) ? rimb : null;
                    case FlowResult.ESITO_FLUSSO_FIRMA_UO:
                        aggiornaRimborsoMissionePrimaFirma(rimborsoDb);
                        break;
                    case FlowResult.ESITO_FLUSSO_RESPINTO_UO:
                    case FlowResult.ESITO_FLUSSO_RESPINTO_UO_SPESA:
                        aggiornaRimborsoMissioneRespinto(flowResult, rimborsoDb);
                        break;
                }
            } else {
                log.warn("Rimborso {} stato anomalo: Stato={}, StatoFlusso={}, Esito={}. Skip.",
                        rimborsoDb.getId(), rimborsoDb.getStato(), rimborsoDb.getStatoFlusso(), flowResult.getStato());
            }
            return null;
        } catch (Exception e) {
            return gestisciEccezioneFlusso(rimborso, flowResult, e);
        }
    }

    // 2. Sostituisci il metodo gestisciEccezioneFlusso:
    private RimborsoMissione gestisciEccezioneFlusso(RimborsoMissione rimborso, FlowResult flowResult, Exception e) {
        String errore = Utility.getMessageException(e);
        if (flowResult != null && FlowResult.ESITO_FLUSSO_FIRMATO.equals(flowResult.getStato()) && rimborso.getId() != null) {
            try {
                RimborsoMissione r = rimborsoMissioneRepository.findById((Long) rimborso.getId()).orElseThrow();
                r.setCommentoFlusso("Firma HappySign acquisita, ma aggiornamento non completato. Dettaglio: " + errore);
                r.setStatoFlusso(Costanti.STATO_RESPINTO_UO_SPESA_FLUSSO);
                r.setStateFlows(FlowResult.ESITO_FLUSSO_RESPINTO_UO_SPESA);
                r.setStato(Costanti.STATO_INSERITO);
                r.setValidato("N");
                r.setStatoInvioSigla(null);
                r.setToBeUpdated();
                rimborsoMissioneRepository.save(r);

                if (mailService != null) {
                    String errorTrace = org.apache.commons.lang.exception.ExceptionUtils.getStackTrace(e);
                    String body = "<h3>Errore Post-Firma HappySign</h3>" +
                            "<p>Il rimborso <b>" + r.getAnno() + "-" + r.getNumero() + "</b> è stato firmato ma l'aggiornamento a DEFINITIVO è fallito.</p>" +
                            "<h4>Stack Trace:</h4><pre>" + errorTrace + "</pre>";
                    mailService.sendEmailError(subjectErrorFlowsRimborso, body, false, true);
                }
            } catch (Exception ex) {
                log.error("Errore durante il fallback di gestisciEccezioneFlusso per rimborso " + rimborso.getId(), ex);
            }
            return null;
        } else {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Errore in aggiornaRimborsoMissione: " + errore);
        }
    }

    private void erroreRimborsoMissione(RimborsoMissione rimborsoMissioneDaAggiornare, FlowResult flowResult) {
        String errore = "Esito flusso non corrispondente con lo stato del rimborso.";
        String testoErrore = getTextErrorRimborso(rimborsoMissioneDaAggiornare, flowResult, errore);
        throw new AwesomeException(CodiciErrore.ERRGEN, errore + " " + testoErrore);
    }

    private String getTextErrorRimborso(RimborsoMissione rimborsoMissione, FlowResult flow, String error) {
        return textErrorFlowsRimborso + getTextErrorRimborsoMissione(rimborsoMissione, flow, error);
    }

    private String getTextErrorRimborsoMissione(RimborsoMissione rimborsoMissione, FlowResult flow, String error) {
        return " con id " + rimborsoMissione.getId() + " " + rimborsoMissione.getAnno() + "-" + rimborsoMissione.getNumero() + " di " + rimborsoMissione.getDatoreLavoroRich() + " collegato al flusso " + flow.getProcessInstanceId() + " con esito " + flow.getStato() + " è andata in errore per il seguente motivo: " + error;
    }

    /*
        private void addToZip(DocumentiContabiliService documentiContabiliService, ZipOutputStream zos, String path, StatoTrasmissione statoTrasmissione) {
            documentiContabiliService.getChildren(documentiContabiliService.getStorageObjectByPath(path).getKey())
                    .stream()
                    .forEach(storageObject -> {
                        try {
                            if (!Optional.ofNullable(storageObject.getPropertyValue(StoragePropertyNames.BASE_TYPE_ID.value()))
                                    .map(String.class::cast)
                                    .filter(s -> s.equals(StoragePropertyNames.CMIS_FOLDER.value()))
                                    .isPresent()) {
                                ZipEntry zipEntryChild = new ZipEntry(statoTrasmissione.getCMISFolderName()
                                        .concat(
                                                Optional.ofNullable(storageObject.getPath())
                                                        .map(s -> s.substring(statoTrasmissione.getStorePath().length()))
                                                        .orElse(StorageDriver.SUFFIX)
                                        ));
                                zos.putNextEntry(zipEntryChild);
                                IOUtils.copyLarge(documentiContabiliService.getResource(storageObject), zos);
                            } else {
                                addToZip(documentiContabiliService, zos, storageObject.getPath(), statoTrasmissione);
                            }
                        } catch (IOException e) {
                            throw new DetailedRuntimeException(e);
                        }
                    });
        }

    */
    public List<StorageObject> getAllDocumentsMissione(RimborsoMissione rimborsoMissione) {
        List<StorageObject> listaDocumentiRimborso = cmisRimborsoMissioneService.getDocumentsRimborsoMissione(rimborsoMissione);

        if (listaDocumentiRimborso == null) {
            listaDocumentiRimborso = new ArrayList<>();
        }

        if (rimborsoMissione.getOrdineMissione() != null) {
            Optional<OrdineMissione> ordineOpt = ordineMissioneRepository.findById((Long) rimborsoMissione.getOrdineMissione().getId());
            List<StorageObject> finalListaDocumentiRimborso = listaDocumentiRimborso;
            ordineOpt.map(ordine -> ordineMissioneService.getDocumentsOrdineMissione(ordine))
                    .ifPresent(finalListaDocumentiRimborso::addAll);
        }

        return listaDocumentiRimborso.isEmpty() ? null : listaDocumentiRimborso;
    }


    public InputStream getResource(StorageObject so) {
        return cmisRimborsoMissioneService.getResource(so);
    }

    private String getTextMailToSendToValidator(String basePath, RimborsoMissione rimborsoMissione) {
        String url = basePath + "/#/rimborso-missione/" + rimborsoMissione.getId() + "/S";
        return "<p>Il rimborso missione <b>" + rimborsoMissione.getAnno() + "-" + rimborsoMissione.getNumero()
                + "</b> della uo " + rimborsoMissione.getUoRich() + " " + rimborsoMissione.getDatoreLavoroRich()
                + " di " + getNominativo(rimborsoMissione.getUid()) + " per la missione a <b>" + rimborsoMissione.getDestinazione()
                + "</b> dal " + DateUtils.getDefaultDateAsString(rimborsoMissione.getDataInizioMissione()) + " al "
                + DateUtils.getDefaultDateAsString(rimborsoMissione.getDataFineMissione()) + " avente per oggetto: <u>"
                + rimborsoMissione.getOggetto() + "</u> è stato inviato per la tua validazione (verifica/completamento dei dati finanziari).</p>"
                + "<p>Si prega di verificarlo attraverso il link: <a href='" + url + "'>Clicca qui per aprire</a></p>";
    }

    private String getTextMailApprovazioneRimborso(RimborsoMissione rimborsoMissione) {
        return "<p>Il rimborso missione <b>" + rimborsoMissione.getAnno() + "-" + rimborsoMissione.getNumero() + "</b> di "
                + getNominativo(rimborsoMissione.getUid()) + " per la missione a <b>" + rimborsoMissione.getDestinazione()
                + "</b> dal " + DateUtils.getDefaultDateAsString(rimborsoMissione.getDataInizioMissione()) + " al "
                + DateUtils.getDefaultDateAsString(rimborsoMissione.getDataFineMissione()) + " avente per oggetto: <u>"
                + rimborsoMissione.getOggetto() + "</u> è stata approvato.</p>";
    }

    private String getTextMailRifiutoRimborso(RimborsoMissione rimborsoMissione) {
        return "<p>Il rimborso missione <b>" + rimborsoMissione.getAnno() + "-" + rimborsoMissione.getNumero() + "</b> di "
                + getNominativo(rimborsoMissione.getUid()) + " per la missione a <b>" + rimborsoMissione.getDestinazione()
                + "</b> avente per oggetto: <u>" + rimborsoMissione.getOggetto() + "</u> è stato respinto"
                + (rimborsoMissione.getCommentoFlusso() == null ? "" : " per il seguente motivo: <i>" + rimborsoMissione.getCommentoFlusso() + "</i>") + ".</p>";
    }

    private String getTextMailReturnToSender(String basePath, RimborsoMissione rimborsoMissione) {
        String url = basePath + "/#/ordine-missione/" + rimborsoMissione.getId();
        return "<p>Il rimborso missione <b>" + rimborsoMissione.getAnno() + "-" + rimborsoMissione.getNumero() + "</b> di "
                + getNominativo(rimborsoMissione.getUid()) + " per la missione a <b>" + rimborsoMissione.getDestinazione()
                + "</b> dal " + DateUtils.getDefaultDateAsString(rimborsoMissione.getDataInizioMissione()) + " al "
                + DateUtils.getDefaultDateAsString(rimborsoMissione.getDataFineMissione()) + " avente per oggetto: <u>"
                + rimborsoMissione.getOggetto() + "</u> è stata respinta da " + getNominativo(securityService.getCurrentUserLogin())
                + " per il seguente motivo: <i>" + rimborsoMissione.getNoteRespingi() + "</i>.</p>"
                + "<p>Si prega di effettuare le opportune correzioni attraverso il link: <a href='" + url + "'>Clicca qui per aprire</a></p>";
    }

    private String getTestoMailAumentoMissioneResponsabileGruppo(RimborsoMissione rimborsoMissione, OrdineMissione ordine) {
        return "<p>Il rimborso missione <b>" + rimborsoMissione.getAnno() + "-" + rimborsoMissione.getNumero() + "</b> di "
                + getNominativo(rimborsoMissione.getUid()) + " per la missione a <b>" + rimborsoMissione.getDestinazione()
                + "</b> dal " + DateUtils.getDefaultDateAsString(rimborsoMissione.getDataInizioMissione()) + " al "
                + DateUtils.getDefaultDateAsString(rimborsoMissione.getDataFineMissione()) + " avente per oggetto: <u>"
                + rimborsoMissione.getOggetto() + "</u> ha un importo totale di € "
                + Utility.numberFormat(rimborsoMissione.getTotaleRimborsoSenzaSpeseAnticipate()) + ".</p>";
    }

    private String getTextMailSendToAdministrative(String basePath, RimborsoMissione rimborsoMissione) {
        String url = basePath + "/#/rimborso-missione/" + rimborsoMissione.getId() + "/S";
        return "<p>Il rimborso missione <b>" + rimborsoMissione.getAnno() + "-" + rimborsoMissione.getNumero()
                + "</b> della uo " + rimborsoMissione.getUoRich() + " " + rimborsoMissione.getDatoreLavoroRich()
                + " di " + getNominativo(rimborsoMissione.getUid()) + " per la missione a <b>" + rimborsoMissione.getDestinazione()
                + "</b> dal " + DateUtils.getDefaultDateAsString(rimborsoMissione.getDataInizioMissione()) + " al "
                + DateUtils.getDefaultDateAsString(rimborsoMissione.getDataFineMissione()) + " avente per oggetto: <u>"
                + rimborsoMissione.getOggetto() + "</u> è stato inviato per la verifica/completamento dei dati finanziari.</p>"
                + "<p>Si prega di verificarlo attraverso il link: <a href='" + url + "'>Clicca qui per aprire</a></p>";
    }


    // Se il valore attuale è zero, prova con i valori aggiornati; altrimenti mantiene o aggiorna se disponibile.
    private BigDecimal calcolaTot(BigDecimal valoreAttuale, BigDecimal calcTotRimborso, BigDecimal toUpdateTotRimborso) {
        if (valoreAttuale.compareTo(BigDecimal.ZERO) == 0) {
            return calcTotRimborso.compareTo(BigDecimal.ZERO) > 0 ? calcTotRimborso :
                    toUpdateTotRimborso.compareTo(BigDecimal.ZERO) > 0 ? toUpdateTotRimborso :
                            BigDecimal.ZERO;
        } else {
            return toUpdateTotRimborso.compareTo(BigDecimal.ZERO) > 0 ? toUpdateTotRimborso : valoreAttuale;
        }
    }


}

