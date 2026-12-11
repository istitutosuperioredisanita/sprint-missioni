package it.cnr.si.missioni.service;

import static org.junit.jupiter.api.Assertions.*;
import com.fasterxml.jackson.databind.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;

class RicercaPersoneTest {
    static final String JSON = "[" +
        "{\"uid\":\"mario.rossi\",\"nome\":\"Mario\",\"cognome\":\"Rossi\",\"matricola\":\"1001\"}," +
        "{\"uid\":\"anna.rossini\",\"nome\":\"Anna\",\"cognome\":\"Rossini\",\"matricola\":\"1002\"}," +
        "{\"uid\":\"luca.verdi\",\"nome\":\"Luca\",\"cognome\":\"Verdi\",\"matricola\":\"2003\"}," +
        "{\"uid\":\"nicolo.d.angelo\",\"nome\":\"Nicolò\",\"cognome\":\"D'Angelo\",\"matricola\":\"3004\"}," +
        "{\"uid\":\"giulia.bianchi\",\"nome\":\"Giulia\",\"cognome\":\"Bianchi Rossi\",\"matricola\":\"4005\"}]";

    static List<String> uids(List<JsonNode> l) { List<String> r = new ArrayList<>(); l.forEach(n -> r.add(n.path("uid").asText())); return r; }

    @Test
    void springSaCreareIlServizioConDueCostruttori() {
        // con due costruttori e nessuno indicato Spring cerca quello senza argomenti e l'applicazione non parte
        try (AnnotationConfigApplicationContext ctx = new AnnotationConfigApplicationContext()) {
            ctx.registerBean(UoService.class, () -> Mockito.mock(UoService.class));
            ctx.register(RicercaPersoneService.class);
            ctx.refresh();
            assertNotNull(ctx.getBean(RicercaPersoneService.class));
        }
    }

    @Test
    void testoVuotoNonCerca() {
        assertTrue(IndicePersone.da(JSON).cerca("", 30).isEmpty());
        assertTrue(IndicePersone.da(JSON).cerca("   ", 30).isEmpty());
        assertTrue(IndicePersone.da(JSON).cerca(null, 30).isEmpty());
    }

    @Test
    void siCercaGiaDallaPrimaLetteraSoloAllInizioDiCognomeONome() {
        IndicePersone i = IndicePersone.da(JSON);
        // "r": cognomi o nomi che iniziano con r; non basta una r qualsiasi (es. nell'uid)
        assertEquals(List.of("mario.rossi", "anna.rossini", "giulia.bianchi"), uids(i.cerca("r", 30)));
        assertEquals(List.of("luca.verdi"), uids(i.cerca("v", 30)));
        assertEquals(List.of("nicolo.d.angelo"), uids(i.cerca("d", 30)));      // D'Angelo: inizia una parola
        assertEquals(List.of("giulia.bianchi"), uids(i.cerca("g b", 30)));      // due parole corte: nome Giulia, cognome Bianchi
        assertEquals(List.of("anna.rossini"), uids(i.cerca("a ros", 30)));      // nome che inizia con a + cognome
        assertTrue(i.cerca("w", 30).isEmpty());
    }

    @Test
    void cercaPerCognomeNomeUidMatricolaSenzaAccentiEMaiuscole() {
        IndicePersone i = IndicePersone.da(JSON);
        // prima chi ha il cognome che inizia con il testo
        assertEquals(List.of("mario.rossi", "anna.rossini", "giulia.bianchi"), uids(i.cerca("ROS", 30)));
        assertEquals(List.of("nicolo.d.angelo"), uids(i.cerca("nicolo", 30)));   // senza accento
        assertEquals(List.of("nicolo.d.angelo"), uids(i.cerca("NICOLÒ", 30)));   // con accento
        assertEquals(List.of("luca.verdi"), uids(i.cerca("2003", 30)));            // matricola
        assertEquals(List.of("luca.verdi"), uids(i.cerca("luca.ver", 30)));        // uid
        assertEquals(List.of("giulia.bianchi"), uids(i.cerca("rossi giu", 30)));   // piu' parole, ordine libero
        assertTrue(i.cerca("zzz", 30).isEmpty());
    }

    @Test
    void rispettaIlMassimo() {
        StringBuilder sb = new StringBuilder("[");
        for (int n = 0; n < 500; n++) sb.append(n > 0 ? "," : "").append("{\"uid\":\"u").append(n).append("\",\"nome\":\"Pippo\",\"cognome\":\"Rossi").append(n).append("\"}");
        sb.append("]");
        assertEquals(30, IndicePersone.da(sb.toString()).cerca("ros", 30).size());
        assertEquals(500, IndicePersone.da(sb.toString()).size());
    }

    @Test
    void elencoVuotoONonValido() {
        assertEquals(0, IndicePersone.da("[]").size());
        assertEquals(0, IndicePersone.da(null).size());
        assertThrows(IllegalArgumentException.class, () -> IndicePersone.da("{non json"));
    }

    @Test
    void caricaUnaVoltaSolaAncheConPiuRichiesteInsiemeEDopoLaScadenzaRicarica() throws Exception {
        AtomicInteger caricamenti = new AtomicInteger();
        AtomicLong ora = new AtomicLong(1_000);
        UoService uo = new UoService() {
            @Override public String getPersone(String u, String c) {
                caricamenti.incrementAndGet();
                try { Thread.sleep(200); } catch (InterruptedException e) { }
                return JSON;
            }
        };
        RicercaPersoneService s = new RicercaPersoneService(uo, ora::get);
        ExecutorService ex = Executors.newFixedThreadPool(8);
        List<Future<String>> f = new ArrayList<>();
        for (int n = 0; n < 8; n++) f.add(ex.submit(() -> s.cerca("000.000", null, "ros")));
        for (Future<String> x : f) assertTrue(x.get().contains("mario.rossi"));
        ex.shutdown();
        assertEquals(1, caricamenti.get());               // 8 richieste contemporanee, un solo caricamento
        s.cerca("000.000", null, "ver");
        assertEquals(1, caricamenti.get());               // dalla memoria
        s.cerca("000.001", null, "ver");
        assertEquals(2, caricamenti.get());               // altra UO
        s.cerca(null, "000", "ver");
        assertEquals(3, caricamenti.get());               // CDS
        ora.addAndGet(RicercaPersoneService.DURATA_MS + 1);
        s.cerca("000.000", null, "ver");
        assertEquals(4, caricamenti.get());               // scaduto: si rilegge
        assertEquals("[]", s.cerca("000.000", null, "  ")); // testo vuoto: nessuna chiamata
        assertEquals(4, caricamenti.get());
        assertEquals(5, s.precarica("000.000", null));    // precarica restituisce quante persone ci sono
        assertEquals(4, caricamenti.get());               // gia' in memoria
    }
}
