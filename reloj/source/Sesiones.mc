// Zancada · sesiones: las que llegan de la app y cuatro de ejemplo.
import Toybox.Lang;

const NOMBRES = ["Rodaje suave", "Umbral por zonas", "Series por ritmo", "Prueba de avisos"];
const RESUMEN = ["30 min en Z2", "3 x 5 min en Z4", "4 x 1 km a 5:30-5:50", "6 min, para probar"];

function minutos(nombre, min, zona) {
    return new Paso(nombre, POR_TIEMPO, min * 60, POR_PULSO, zona, zona, zona);
}

// Los pasos tal como los manda la app: [nombre, medida, total, objetivo, a, b, nivel]
function pasosDe(l) {
    var sale = [];
    for (var k = 0; k < l.size(); k += 1) {
        sale.add(new Paso(l[k][0], l[k][1], l[k][2], l[k][3], l[k][4], l[k][5], l[k][6]));
    }
    return sale;
}

function sesion(n) {
    if (n == 0) { return [minutos("Suave", 30, 2)]; }
    if (n == 1) {
        return [minutos("Calentar", 10, 2),
            minutos("Umbral 1/3", 5, 4), minutos("Recupera", 3, 2),
            minutos("Umbral 2/3", 5, 4), minutos("Recupera", 3, 2),
            minutos("Umbral 3/3", 5, 4), minutos("Soltar", 8, 2)];
    }
    if (n == 2) {
        var l = [minutos("Calentar", 10, 2)];
        for (var k = 1; k <= 4; k += 1) {
            l.add(new Paso("Serie " + k.toString() + "/4", POR_DISTANCIA, 1000, POR_RITMO, 330, 350, 4));
            // Recuperación corta: sin vigilar, que el pulso no baja tan rápido
            if (k < 4) { l.add(new Paso("Recupera", POR_TIEMPO, 120, SIN_OBJETIVO, 0, 0, 1)); }
        }
        l.add(minutos("Soltar", 8, 2));
        return l;
    }
    return [new Paso("Tranquilo", POR_TIEMPO, 120, POR_RITMO, 390, 450, 2),
        new Paso("Alegre", POR_TIEMPO, 120, POR_RITMO, 300, 360, 4),
        new Paso("Tranquilo", POR_TIEMPO, 120, POR_RITMO, 390, 450, 2)];
}
