package app.zancada;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Lee mensajes «q=1;h=162» y escribe la frase de cada uno. Lo usa tests/voz.js. */
public class DiFrases {
    public static void main(String[] x) throws Exception {
        if (x.length > 0) { puerta(); return; }
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
        PrintStream out = new PrintStream(System.out, true, "UTF-8");
        for (String l; (l = in.readLine()) != null; ) {
            Map<String, Object> m = new HashMap<>();
            for (String p : l.split(";")) { String[] kv = p.split("="); if (kv.length == 2) m.put(kv[0], Integer.valueOf(kv[1])); }
            out.println(Frases.de(m));
        }
    }

    private static void puerta() throws Exception {
        List<Map<String, Integer>> llega = Collections.synchronizedList(new ArrayList<>());
        Escucha e = new Escucha(0, llega::add);
        String[] van = {"GET /aviso?q=1&h=162&x=1798000000 HTTP/1.1\r\nHost: 127.0.0.1", "GET /aviso?q=2&s=-5&mal=hola HTTP/1.0"};
        String[] no = {"GET /aviso?h=3 HTTP/1.1", "GET /otra?q=1 HTTP/1.1", "POST /aviso?q=1 HTTP/1.1", "basura", "GET /aviso?q=1 HTTP/1.1\r\nSec-Fetch-Site: cross-site",
            "GET /aviso?q=1 HTTP/1.1\r\nOrigin: https://otra.web", "GET /aviso?q=" + "1".repeat(3000) + " HTTP/1.1"};
        for (String p : van) si(pide(e, p).startsWith("HTTP/1.1 200"), p);
        for (String p : no) si(!pide(e, p).contains(" 200 "), p);
        si(pide(e, van[0]).endsWith("{\"ok\":1}"), "sigue atendiendo después de lo malo");
        Thread.sleep(100);
        si(llega.size() == 3 && llega.get(0).get("h") == 162 && llega.get(1).get("s") == -5 && !llega.get(1).containsKey("mal"), "llegan los números: " + llega);
        e.cierra();
    }
    private static void si(boolean ok, String que) { if (!ok) { System.err.println("Puerta: " + que); System.exit(1); } }
    private static String pide(Escucha e, String p) throws IOException {
        try (java.net.Socket s = new java.net.Socket("127.0.0.1", e.puerto())) {
            s.setSoTimeout(5000);
            s.getOutputStream().write((p + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
            return new String(s.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        } catch (java.net.SocketException x) { return "cortada"; }
    }
}
