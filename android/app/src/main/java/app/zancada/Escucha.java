package app.zancada;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.function.Consumer;

/**
 * Recibe los avisos del reloj (reloj/source/Voz.mc). Garmin Connect los entrega en este mismo móvil:
 * solo se atiende a 127.0.0.1, así que nadie de la red llega aquí. Sin Android: se prueba en el ordenador.
 */
final class Escucha {
    static final int PUERTO = 17381;
    private final ServerSocket puerta;
    private final Consumer<Map<String, Integer>> alLlegar;

    Escucha(int puerto, Consumer<Map<String, Integer>> alLlegar) throws IOException {
        this.alLlegar = alLlegar;
        puerta = new ServerSocket(puerto, 5, InetAddress.getByName("127.0.0.1"));
        Thread t = new Thread(this::atiende, "escucha");
        t.setDaemon(true);
        t.start();
    }

    int puerto() { return puerta.getLocalPort(); }

    private void atiende() {
        while (!puerta.isClosed()) {
            try (Socket s = puerta.accept()) {
                s.setSoTimeout(3000);
                Map<String, Integer> m = lee(s);
                byte[] cuerpo = (m == null ? "{\"ok\":0}" : "{\"ok\":1}").getBytes(StandardCharsets.UTF_8);
                OutputStream o = s.getOutputStream();
                o.write(("HTTP/1.1 " + (m == null ? "400 Bad Request" : "200 OK") + "\r\nContent-Type: application/json\r\nContent-Length: "
                    + cuerpo.length + "\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.UTF_8));
                o.write(cuerpo); o.flush();
                if (m != null) alLlegar.accept(m);
            } catch (IOException e) { /* una conexión rota no para las demás */ }
        }
    }

    // GET /aviso?q=1&h=162… → sus números. null si no es un aviso del reloj
    private static Map<String, Integer> lee(Socket s) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.UTF_8), 1024);
        String primera = linea(in);
        boolean web = false;
        String l = primera;
        for (int k = 0; k < 60 && l != null && !l.isEmpty(); k++) {
            l = linea(in);
            // Una página abierta en el navegador del móvil no puede hacerse pasar por el reloj
            String b = l == null ? "" : l.toLowerCase();
            if (b.startsWith("sec-fetch-") || b.startsWith("origin:") || b.startsWith("referer:")) web = true;
        }
        if (web || primera == null || !primera.startsWith("GET /aviso?")) return null;
        int fin = primera.indexOf(' ', 11);
        Map<String, Integer> m = new HashMap<>();
        for (String p : primera.substring(11, fin < 0 ? primera.length() : fin).split("&")) {
            int i = p.indexOf('=');
            if (i > 0) try { m.put(p.substring(0, i), Integer.valueOf(p.substring(i + 1))); } catch (NumberFormatException e) { /* no es un número: sobra */ }
        }
        return m.containsKey("q") ? m : null;
    }

    private static String linea(BufferedReader in) throws IOException {
        StringBuilder b = new StringBuilder();
        for (int c; (c = in.read()) != -1; ) {
            if (c == '\n') return b.toString();
            if (c != '\r') b.append((char) c);
            if (b.length() > 2000) throw new IOException("demasiado largo");
        }
        return b.length() > 0 ? b.toString() : null;
    }

    void cierra() { try { puerta.close(); } catch (IOException e) { /* ya estaba cerrada */ } }
}
