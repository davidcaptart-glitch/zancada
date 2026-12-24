package app.zancada;

import java.util.Map;

/** Convierte lo que manda el reloj (reloj/source/Voz.mc) en lo que se dice. Sin Android: se prueba en el ordenador. */
final class Frases {
    static final int PASADO = 1, CORTO = 2, DENTRO = 3, CAMBIO = 4, FIN = 5, KILOMETRO = 6, PAUSA = 7, SIGUE = 8;
    private static final int LIBRE = 0, PULSO = 1, POR_DISTANCIA = 1;

    private Frases() { }

    /** La frase, o null si el mensaje no se entiende. */
    static String de(Map<?, ?> m) {
        int zona = n(m, "z"), pulso = n(m, "h"), ritmo = n(m, "s");
        boolean porPulso = n(m, "o") == PULSO;
        switch (n(m, "q")) {
            case PASADO:
                return porPulso ? "Más lento. " + (zona > n(m, "b") ? "Has pasado a zona " + zona + ". " : "") + pulsaciones(pulso)
                    : "Más lento. " + (ritmo > 0 ? "Vas a " + ritmo(ritmo) + "." : "");
            case CORTO:
                return porPulso ? "Más rápido. " + (zona > 0 && zona < n(m, "a") ? "Estás en zona " + zona + ". " : "") + "Toca " + zonas(m) + "."
                    : "Más rápido. " + (ritmo > 0 ? "Vas a " + ritmo(ritmo) + "." : "");
            case DENTRO:
                return porPulso ? "Bien. Estás en " + zonas(m) + "." : "Bien. Ese es el ritmo.";
            case CAMBIO: {
                int giro = n(m, "g");
                String meta = n(m, "o") == LIBRE ? "Ahora, a tu aire" : (giro > 0 ? "Sube a " : giro < 0 ? "Baja a " : "Ahora, ") + objetivo(m);
                String cuanto = cuanto(n(m, "m"), n(m, "n"));
                return meta + (cuanto.isEmpty() ? "" : ". " + cuanto) + ".";
            }
            case FIN:
                return n(m, "c") == 1 ? "¡Objetivo cumplido! Buen trabajo." : "Sesión acabada.";
            case KILOMETRO:
                return "Kilómetro " + n(m, "k") + ". " + (ritmo > 0 ? "Ritmo medio, " + ritmo(ritmo) + ". " : "") + pulsaciones(pulso);
            case PAUSA: return "En pausa.";
            case SIGUE: return "Seguimos.";
            default: return null;
        }
    }

    private static String pulsaciones(int p) { return p > 0 ? p + " pulsaciones." : ""; }

    private static String zonas(Map<?, ?> m) {
        int a = n(m, "a"), b = n(m, "b");
        return "zona " + a + (b > a ? " a " + b : "");
    }

    private static String objetivo(Map<?, ?> m) {
        return n(m, "o") == PULSO ? zonas(m) : "ritmo entre " + ritmo(n(m, "a")) + " y " + ritmo(n(m, "b"));
    }

    /** 372 segundos por km: «6 12». Con «6:12» la voz podría leer una hora. */
    static String ritmo(int seg) {
        int s = seg % 60;
        return seg / 60 + (s == 0 ? " justos" : s < 10 ? " cero " + s : " " + s);
    }

    static String cuanto(int medida, int total) {
        if (total <= 0) return "";
        if (medida == POR_DISTANCIA) {
            if (total < 1000) return total + " metros";
            String km = total % 1000 == 0 ? "" + total / 1000 : String.format(java.util.Locale.ROOT, "%.1f", total / 1000.0).replace('.', ',').replace(",0", "");
            return km + (km.equals("1") ? " kilómetro" : " kilómetros");
        }
        int min = total / 60, s = total % 60;
        String a = min == 0 ? "" : min == 1 ? "1 minuto" : min + " minutos", b = s == 0 ? "" : s + " segundos";
        return a.isEmpty() ? b : b.isEmpty() ? a : a + " y " + b;
    }

    static int n(Map<?, ?> m, String clave) {
        Object v = m.get(clave);
        return v instanceof Number ? ((Number) v).intValue() : 0;
    }
}
