package it.cnr.si.missioni.service;

import static org.junit.jupiter.api.Assertions.*;

import java.io.File;
import java.sql.Connection;
import java.sql.DriverManager;
import java.util.LinkedHashMap;
import java.util.Map;
import liquibase.Liquibase;
import liquibase.database.DatabaseFactory;
import liquibase.database.jvm.JdbcConnection;
import liquibase.resource.DirectoryResourceAccessor;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

class DatiUoRepositoryAggiornamentoTest {

    private static final String URL = "jdbc:h2:mem:agg;MODE=Oracle;DB_CLOSE_DELAY=-1";

    @Test
    void aggiornaSoloLeUoIndicateELasciaGliAltriCampi() throws Exception {
        Connection c = DriverManager.getConnection(URL);
        var db = DatabaseFactory.getInstance().findCorrectDatabaseImplementation(new JdbcConnection(c));
        try (Liquibase lb = new Liquibase("config/liquibase/changelog/00000000000000_initial_schema_missioni.xml", new DirectoryResourceAccessor(new File("src/main/resources")), db)) {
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
        JdbcTemplate jdbc = new JdbcTemplate(new DriverManagerDataSource(URL));
        jdbc.update("INSERT INTO DATI_UO (CODICE_UO, UID_DIRETTORE, FIRMA_SPESA, ORDINE_DA_VALIDARE) VALUES ('000001', 'a@iss.it', 'N', 'S')");
        jdbc.update("INSERT INTO DATI_UO (CODICE_UO, UID_DIRETTORE, FIRMA_SPESA, ORDINE_DA_VALIDARE) VALUES ('000002', NULL, NULL, 'S')");
        jdbc.update("INSERT INTO DATI_UO (CODICE_UO, UID_DIRETTORE, FIRMA_SPESA, ORDINE_DA_VALIDARE) VALUES ('000003', 'c@iss.it', NULL, 'N')");

        DatiUoRepository repo = new DatiUoRepository(jdbc);
        Map<String, String> nuovi = new LinkedHashMap<>();
        nuovi.put("000001", "nuovo@iss.it"); // aggiornato
        nuovi.put("000002", "primo@iss.it"); // aggiunto dove mancava
        nuovi.put("999999", "fantasma@iss.it"); // UO che non c'e': non si crea
        assertEquals(2, repo.aggiornaDirettori(nuovi));

        Map<String, String[]> righe = new LinkedHashMap<>();
        jdbc.query("SELECT CODICE_UO, UID_DIRETTORE, FIRMA_SPESA, ORDINE_DA_VALIDARE FROM DATI_UO ORDER BY CODICE_UO",
            rs -> {
                righe.put(rs.getString(1), new String[]{rs.getString(2), rs.getString(3), rs.getString(4)});
            });
        assertEquals(3, righe.size(), "nessuna UO nuova");
        assertArrayEquals(new String[]{"nuovo@iss.it", "N", "S"}, righe.get("000001"));
        assertArrayEquals(new String[]{"primo@iss.it", null, "S"}, righe.get("000002"));
        assertArrayEquals(new String[]{"c@iss.it", null, "N"}, righe.get("000003"), "non indicata: invariata");
    }
}
