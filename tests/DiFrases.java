package app.zancada;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Lee mensajes «q=1;h=162» y escribe la frase de cada uno. Lo usa tests/voz.js. */
public class DiFrases {
    public static void main(String[] x) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
        PrintStream out = new PrintStream(System.out, true, "UTF-8");
        for (String l; (l = in.readLine()) != null; ) {
            Map<String, Object> m = new HashMap<>();
            for (String p : l.split(";")) { String[] kv = p.split("="); if (kv.length == 2) m.put(kv[0], Integer.valueOf(kv[1])); }
            out.println(Frases.de(m));
        }
    }
}
