package it.cnr.si.missioni.service;

import static org.junit.jupiter.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import liquibase.Liquibase;
import liquibase.database.DatabaseFactory;
import liquibase.database.jvm.JdbcConnection;
import liquibase.resource.DirectoryResourceAccessor;
import it.cnr.si.missioni.util.data.*;
import java.io.File;
import java.sql.Connection;
import java.sql.DriverManager;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

class DatiUoRepositoryTest {

    @Test
    void tabelleVuoteEpoiLeggeIDatiInseriti() throws Exception {
        Connection c = DriverManager.getConnection("jdbc:h2:mem:t;MODE=Oracle;DB_CLOSE_DELAY=-1");
        var db = DatabaseFactory.getInstance().findCorrectDatabaseImplementation(new JdbcConnection(c));
        File dir = new File("src/main/resources");
        try (Liquibase lb = new Liquibase("config/liquibase/changelog/00000000000000_initial_schema_missioni.xml", new DirectoryResourceAccessor(dir), db)) {
            // i changeSet 00000000000000 e 00000000000002 sono dello schema Oracle: qui si saltano
            lb.markNextChangeSetRan("");
            lb.markNextChangeSetRan("");
            lb.update("");
        }
        // il changelog carica i dati ISS dai CSV: il test parte da tabelle vuote
        try (var st = c.createStatement()) {
            st.execute("DELETE FROM UTENTE_SPECIALE_UO");
            st.execute("DELETE FROM UTENTE_SPECIALE");
            st.execute("DELETE FROM DATI_UO");
        }
        DatiUoRepository repo = new DatiUoRepository(new JdbcTemplate(new org.springframework.jdbc.datasource.DriverManagerDataSource("jdbc:h2:mem:t;MODE=Oracle;DB_CLOSE_DELAY=-1")));
        ObjectMapper om = new ObjectMapper();
        DatiUo atteso = om.readValue(new File("src/test/resources/dati/datiUo.json"), DatiUo.class);
        DataUsersSpecial attesoUtenti = om.readValue(new File("src/test/resources/dati/usersSpecialForUo.json"), DataUsersSpecial.class);

        // tabelle svuotate dal test: nessun dato inserito
        assertTrue(repo.leggiDatiUo().getUo().isEmpty());
        assertTrue(repo.leggiUtentiSpeciali().getUsersSpecials().isEmpty());

        // si inseriscono i dati della prova (come farebbe un amministratore con SQL)
        JdbcTemplate jdbc = new JdbcTemplate(new org.springframework.jdbc.datasource.DriverManagerDataSource("jdbc:h2:mem:t;MODE=Oracle;DB_CLOSE_DELAY=-1"));
        for (Uo u : atteso.getUo()) {
            jdbc.update("INSERT INTO DATI_UO (CODICE_UO, UID_DIRETTORE, FIRMA_SPESA, ORDINE_DA_VALIDARE) VALUES (?, ?, ?, ?)",
                u.getCodiceUo(), u.getUidDirettore(), u.getFirmaSpesa(), u.getOrdineDaValidare() == null ? "N" : u.getOrdineDaValidare());
        }
        for (UsersSpecial u : attesoUtenti.getUsersSpecials()) {
            jdbc.update("INSERT INTO UTENTE_SPECIALE (UID_UTENTE, TUTTE_LE_UO) VALUES (?, ?)", u.getUid(), u.getAll() == null ? "N" : u.getAll());
            for (UoForUsersSpecial r : u.getUoForUsersSpecials()) {
                jdbc.update("INSERT INTO UTENTE_SPECIALE_UO (UID_UTENTE, CODICE_UO, ORDINE_DA_VALIDARE, RENDI_DEFINITIVO) VALUES (?, ?, ?, ?)",
                    u.getUid(), r.getCodice_uo(), r.getOrdine_da_validare() == null ? "N" : r.getOrdine_da_validare(), r.getRendi_definitivo());
            }
        }
        DatiUo letto = repo.leggiDatiUo();
        assertEquals(atteso.getUo().size(), letto.getUo().size());
        Map<String, Uo> m = new HashMap<>();
        letto.getUo().forEach(u -> m.put(u.getCodiceUo(), u));
        for (Uo a : atteso.getUo()) {
            Uo l = m.get(a.getCodiceUo());
            assertNotNull(l, a.getCodiceUo());
            assertEquals(a.getUidDirettore(), l.getUidDirettore(), a.getCodiceUo());
            assertEquals(a.getFirmaSpesa(), l.getFirmaSpesa(), a.getCodiceUo());
            assertEquals(a.getOrdineDaValidare(), l.getOrdineDaValidare(), a.getCodiceUo());
        }
        DataUsersSpecial attesoU = attesoUtenti;
        DataUsersSpecial lettoU = repo.leggiUtentiSpeciali();
        assertEquals(attesoU.getUsersSpecials().size(), lettoU.getUsersSpecials().size());
        Map<String, UsersSpecial> mu = new HashMap<>();
        lettoU.getUsersSpecials().forEach(u -> mu.put(u.getUid(), u));
        for (UsersSpecial a : attesoU.getUsersSpecials()) {
            UsersSpecial l = mu.get(a.getUid());
            assertNotNull(l, a.getUid());
            assertEquals(a.getAll(), l.getAll());
            assertEquals(a.getUoForUsersSpecials().size(), l.getUoForUsersSpecials().size(), a.getUid());
            Map<String, UoForUsersSpecial> mr = new HashMap<>();
            l.getUoForUsersSpecials().forEach(r -> mr.put(r.getCodice_uo(), r));
            for (UoForUsersSpecial r : a.getUoForUsersSpecials()) {
                assertEquals(r.getOrdine_da_validare(), mr.get(r.getCodice_uo()).getOrdine_da_validare(), a.getUid() + " " + r.getCodice_uo());
                assertEquals(r.getRendi_definitivo(), mr.get(r.getCodice_uo()).getRendi_definitivo());
            }
        }
    }
}
