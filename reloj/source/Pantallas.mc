// Zancada · pantallas y botones.
import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.WatchUi;

const VERDE = 0x00AA55;
const ROJO = 0xCC2200;
const AZUL = 0x0066CC;
const GRIS = 0x444444;
const FRANJA = 40;          // alto de la franja de estado

function app() as ZancadaApp {
    return Application.getApp() as ZancadaApp;
}

function limpia(dc, fondo) {
    dc.setColor(Graphics.COLOR_WHITE, fondo);
    dc.clear();
}

// Escribe una línea centrada y devuelve dónde empieza la siguiente
function linea(dc, y, letra, texto) {
    dc.drawText(dc.getWidth() / 2, y, letra, texto, Graphics.TEXT_JUSTIFY_CENTER);
    return y + dc.getFontHeight(letra);
}

// La letra más grande de la lista en la que cabe el texto
function cabe(dc, letras, texto) {
    for (var k = 0; k < letras.size() - 1; k += 1) {
        if (dc.getTextWidthInPixels(texto, letras[k]) <= dc.getWidth() - 12) { return letras[k]; }
    }
    return letras[letras.size() - 1];
}

/* ---------- Elegir sesión ---------- */
// Lo que se puede elegir: la sesión de la app, las de ejemplo y el vínculo. [título, resumen, qué es]
const DE_LA_APP = -1;
const VINCULO = -2;
function opciones() {
    var b = app().buzon;
    var l = [];
    var s = b.sesion();
    if (s != null) { l.add([s["titulo"], s["resumen"], DE_LA_APP]); }
    for (var k = 0; k < NOMBRES.size(); k += 1) { l.add([NOMBRES[k], RESUMEN[k], k]); }
    if (b.hay()) { l.add(b.vinculado() ? ["App vinculada", "Toca para buscar la sesión", VINCULO] : ["Vincular", "con Zancada en el móvil", VINCULO]); }
    return l;
}

// «Hoy» o «25/12», según el día de la sesión
function cuando(iso) {
    var h = Time.Gregorian.info(Time.now(), Time.FORMAT_SHORT);
    var hoy = h.year.format("%04d") + "-" + h.month.format("%02d") + "-" + h.day.format("%02d");
    return iso.equals(hoy) ? "Hoy" : "Para el " + iso.substring(8, 10) + "/" + iso.substring(5, 7);
}

class ElegirView extends WatchUi.View {
    static var n = 0;

    function initialize() {
        View.initialize();
    }

    function onUpdate(dc) {
        limpia(dc, Graphics.COLOR_BLACK);
        var l = opciones();
        if (n >= l.size()) { n = 0; }
        var o = l[n];
        var b = app().buzon;
        var arriba = o[2] == DE_LA_APP ? cuando(b.sesion()["fecha"]) : (o[2] == VINCULO ? "Zancada" : "Ejemplo");
        var y = linea(dc, 14, Graphics.FONT_XTINY, arriba + "  " + (n + 1).toString() + "/" + l.size().toString());
        y = linea(dc, y + 24, cabe(dc, [Graphics.FONT_MEDIUM, Graphics.FONT_SMALL, Graphics.FONT_TINY], o[0]), o[0]);
        y = linea(dc, y + 6, cabe(dc, [Graphics.FONT_TINY, Graphics.FONT_XTINY], o[1]), o[1]);
        if (b.hay() && b.vinculado() && (o[2] == VINCULO || n == 0)) {
            linea(dc, y + 14, Graphics.FONT_XTINY, b.estado == MIRANDO ? "Buscando sesión..." : (b.estado == SIN_RED ? "Sin conexión" : (b.sesion() == null ? "Nada nuevo de la app" : "Al día")));
        }
        linea(dc, dc.getHeight() - 30, Graphics.FONT_XTINY, "Desliza o toca");
    }
}

class ElegirDelegate extends WatchUi.BehaviorDelegate {
    function initialize() {
        BehaviorDelegate.initialize();
    }

    function onNextPage() {
        return me.mueve(1);
    }

    function onPreviousPage() {
        return me.mueve(-1);
    }

    function mueve(d) {
        var cuantas = opciones().size();
        ElegirView.n = (ElegirView.n + d + cuantas) % cuantas;
        WatchUi.requestUpdate();
        return true;
    }

    function onSelect() {
        var l = opciones();
        if (ElegirView.n >= l.size()) { return true; }
        var o = l[ElegirView.n];
        var b = app().buzon;
        if (o[2] == VINCULO) {
            if (b.vinculado()) { b.mira(); }
            else { b.vincula(); WatchUi.pushView(new VincularView(), new VincularDelegate(), WatchUi.SLIDE_LEFT); }
            WatchUi.requestUpdate();
            return true;
        }
        var s = b.sesion();
        var c = o[2] == DE_LA_APP ? new Carrera(o[0], pasosDe(s["pasos"]), s["id"]) : new Carrera(o[0], sesion(o[2]), null);
        app().carrera = c;
        WatchUi.pushView(new CarreraView(c), new CarreraDelegate(c), WatchUi.SLIDE_LEFT);
        return true;
    }
}

/* ---------- Vincular ---------- */
class VincularView extends WatchUi.View {
    function initialize() {
        View.initialize();
    }

    function onUpdate(dc) {
        var b = app().buzon;
        limpia(dc, Graphics.COLOR_BLACK);
        var y = linea(dc, 20, Graphics.FONT_SMALL, "Vincular");
        if (b.vinculado()) {
            linea(dc, y + 30, Graphics.FONT_MEDIUM, "Vinculado");
            linea(dc, dc.getHeight() - 32, Graphics.FONT_XTINY, "Pulsa para volver");
        } else if (b.codigo != null) {
            y = linea(dc, y + 16, Graphics.FONT_NUMBER_MEDIUM, b.codigo.substring(0, 3) + " " + b.codigo.substring(3, 6));
            y = linea(dc, y + 10, Graphics.FONT_XTINY, "Escríbelo en la app:");
            linea(dc, y, Graphics.FONT_XTINY, "Ajustes, Reloj Garmin");
        } else {
            linea(dc, y + 30, cabe(dc, [Graphics.FONT_TINY, Graphics.FONT_XTINY], b.fallo == null ? "Pidiendo código..." : b.fallo), b.fallo == null ? "Pidiendo código..." : b.fallo);
        }
    }
}

class VincularDelegate extends WatchUi.BehaviorDelegate {
    function initialize() {
        BehaviorDelegate.initialize();
    }

    function onSelect() {
        return me.onBack();
    }

    function onBack() {
        app().buzon.dejaDeVincular();
        ElegirView.n = 0;
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        return true;
    }
}

/* ---------- Corriendo ---------- */
class CarreraView extends WatchUi.View {
    var c;

    function initialize(carrera) {
        View.initialize();
        me.c = carrera;
    }

    function onUpdate(dc) {
        if (me.c.estado == LISTA) { me.lista(dc); }
        else if (me.c.estado >= GUARDADA) { me.terminada(dc); }
        else if (me.c.avisoQueda > 0) { if (me.c.aviso == FIN) { me.cumplido(dc); } else { me.aviso(dc); } }
        else if (me.c.pagina == 1) { me.entreno(dc); }
        else { me.corriendo(dc); }
    }

    function lista(dc) {
        limpia(dc, Graphics.COLOR_BLACK);
        var y = linea(dc, 20, cabe(dc, [Graphics.FONT_SMALL, Graphics.FONT_TINY], me.c.titulo), me.c.titulo);
        dc.setColor(me.c.hayGps() ? Graphics.COLOR_GREEN : Graphics.COLOR_YELLOW, Graphics.COLOR_TRANSPARENT);
        y = linea(dc, y + 20, Graphics.FONT_TINY, me.c.hayGps() ? "GPS listo" : "Buscando GPS...");
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        linea(dc, y + 6, Graphics.FONT_TINY, "Pulso " + (me.c.pulso == null ? "--" : me.c.pulso.toString()));
        linea(dc, dc.getHeight() - 56, Graphics.FONT_XTINY, "Botón de acción:");
        linea(dc, dc.getHeight() - 32, Graphics.FONT_XTINY, "empezar");
    }

    function objetivo() {
        var p = me.c.motor.paso();
        if (p == null) { return ""; }
        var lim = me.c.motor.limites();
        if (p.objetivo == POR_PULSO && lim != null) {
            return objetivoTexto(p) + "  " + lim[0].toString() + "-" + lim[1].toString();
        }
        return objetivoTexto(p);
    }

    function aviso(dc) {
        var q = me.c.aviso;
        limpia(dc, q == PASADO ? ROJO : (q == CORTO ? AZUL : (q == CAMBIO ? GRIS : VERDE)));
        var p = me.c.motor.paso();
        if (p == null) { return; }
        var y = linea(dc, 24, Graphics.FONT_TINY, p.nombre);
        y = linea(dc, y + 12, cabe(dc, [Graphics.FONT_LARGE, Graphics.FONT_MEDIUM, Graphics.FONT_SMALL, Graphics.FONT_TINY], me.c.avisoTexto), me.c.avisoTexto);
        if (q == CAMBIO) {
            linea(dc, y + 12, Graphics.FONT_SMALL, faltaTexto(me.c.motor));
        } else {
            var ahora = p.objetivo == POR_RITMO ? ritmo(me.c.motor.velocidad) : (me.c.pulso == null ? "--" : me.c.pulso.toString());
            y = linea(dc, y + 8, Graphics.FONT_MEDIUM, ahora);
            linea(dc, y + 4, Graphics.FONT_TINY, me.objetivo());
        }
    }

    // Objetivo de la sesión conseguido: el resumen, y se puede seguir corriendo
    function cumplido(dc) {
        limpia(dc, me.c.motor.saltado ? GRIS : VERDE);
        var y = linea(dc, 14, Graphics.FONT_LARGE, me.c.avisoTexto);
        if (!me.c.motor.saltado) { y = linea(dc, y, Graphics.FONT_TINY, "Lo has cumplido"); }
        me.datos(dc, y + 6, 3);
    }

    // Filas «nombre ... valor» con los totales de la carrera
    function datos(dc, y, cuantas) {
        var c = me.c;
        var ritmoMedio = ritmo(media(c.metros, c.motor.t)) + " /km";
        var filas = [["Distancia", km(c.metros)], ["Ritmo medio", ritmoMedio],
            ["Pulso medio", c.pulsoMedio == null ? "--" : c.pulsoMedio.toString()],
            ["Pulso", c.pulso == null ? "--" : c.pulso.toString()]];
        for (var k = 0; k < cuantas; k += 1) {
            dc.drawText(12, y, Graphics.FONT_TINY, filas[k][0], Graphics.TEXT_JUSTIFY_LEFT);
            dc.drawText(dc.getWidth() - 12, y, Graphics.FONT_TINY, filas[k][1], Graphics.TEXT_JUSTIFY_RIGHT);
            y += dc.getFontHeight(Graphics.FONT_TINY);
        }
    }

    // Segunda página: cómo va el entreno
    function entreno(dc) {
        limpia(dc, Graphics.COLOR_BLACK);
        var y = linea(dc, 8, Graphics.FONT_NUMBER_MEDIUM, reloj(me.c.motor.t));
        me.datos(dc, y + 4, 4);
        me.franja(dc);
    }

    function corriendo(dc) {
        limpia(dc, Graphics.COLOR_BLACK);
        var m = me.c.motor;
        var p = m.paso();
        var w = dc.getWidth();
        var alto = FRANJA;
        var y = linea(dc, 8, Graphics.FONT_TINY, p == null ? (m.saltado ? "Sesión acabada" : "Objetivo cumplido") : p.nombre);
        y = linea(dc, y, Graphics.FONT_NUMBER_MEDIUM, p == null ? reloj(m.t) : (p.medida == POR_TIEMPO ? reloj(m.falta()) : m.falta().toNumber().toString()));
        linea(dc, y, Graphics.FONT_TINY, me.objetivo());
        // Pulso a la izquierda, ritmo a la derecha
        y = dc.getHeight() - alto - dc.getFontHeight(Graphics.FONT_SMALL) - 4;
        dc.drawText(w / 4, y, Graphics.FONT_SMALL, me.c.pulso == null ? "--" : me.c.pulso.toString(), Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(w * 3 / 4, y, Graphics.FONT_SMALL, ritmo(m.velocidad), Graphics.TEXT_JUSTIFY_CENTER);
        me.franja(dc);
    }

    // Franja fija con el estado, en texto además de color
    function franja(dc) {
        var m = me.c.motor;
        var p = m.paso();
        var w = dc.getWidth();
        var alto = FRANJA;
        var texto = "Sin objetivo";
        var color = GRIS;
        if (me.c.estado == EN_PAUSA) { texto = me.c.fallo ? "No se ha guardado" : "En pausa"; }
        else if (p == null) { texto = "Pausa para guardar"; }
        else if (p.objetivo != SIN_OBJETIVO) {
            if (m.limites() == null) { texto = "Faltan tus zonas"; }
            else if (m.valor() == null) { texto = p.objetivo == POR_RITMO ? (me.c.hayGps() ? "Midiendo ritmo" : "Sin GPS") : "Sin pulso"; }
            else if (m.lado > 0) { texto = "Por encima"; color = ROJO; }
            else if (m.lado < 0) { texto = "Por debajo"; color = AZUL; }
            else { texto = "En objetivo"; color = VERDE; }
        }
        dc.setColor(color, color);
        dc.fillRectangle(0, dc.getHeight() - alto, w, alto);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, dc.getHeight() - alto / 2, Graphics.FONT_TINY, texto, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    function terminada(dc) {
        var guardada = me.c.estado == GUARDADA;
        limpia(dc, Graphics.COLOR_BLACK);
        var y = linea(dc, 20, Graphics.FONT_MEDIUM, guardada ? "Guardada" : "Descartada");
        if (guardada) {
            y = linea(dc, y, Graphics.FONT_SMALL, reloj(me.c.motor.t));
            me.datos(dc, y + 4, 3);
            var b = app().buzon;
            if (me.c.enviada != null && b.vinculado()) {
                var sale = b.pendientes();
                var falta = false;
                for (var k = 0; k < sale.size(); k += 1) { if (sale[k]["id"].equals(me.c.enviada)) { falta = true; } }
                linea(dc, dc.getHeight() - 58, Graphics.FONT_XTINY, !falta ? "Enviada a la app" : (b.estado == MIRANDO ? "Enviando a la app..." : "Se enviará más tarde"));
            }
        }
        linea(dc, dc.getHeight() - 32, Graphics.FONT_XTINY, "Pulsa para volver");
    }
}

// Los pasos solo se cambian con botones, para que un roce no salte uno. Deslizar arriba o abajo cambia de página
class CarreraDelegate extends WatchUi.InputDelegate {
    var c;

    function initialize(carrera) {
        InputDelegate.initialize();
        me.c = carrera;
    }

    function onKey(e) {
        var k = e.getKey();
        if (k != WatchUi.KEY_ENTER && k != WatchUi.KEY_ESC) { return false; }
        var accion = k == WatchUi.KEY_ENTER;
        if (me.c.estado >= GUARDADA || (me.c.estado == LISTA && !accion)) {
            me.c.cierra();
            app().carrera = null;
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
        } else if (me.c.estado == EN_MARCHA) {
            if (accion) {
                me.c.pausa();
                menuPausa(me.c);
            } else {
                me.c.pasoSiguiente();
            }
        } else if (accion) {
            me.c.empieza();
        } else {
            menuPausa(me.c);
        }
        return true;
    }

    function onSwipe(e) {
        var d = e.getDirection();
        if (d == WatchUi.SWIPE_UP || d == WatchUi.SWIPE_DOWN) {
            me.c.pagina = 1 - me.c.pagina;
            WatchUi.requestUpdate();
        }
        return true;
    }

    function onTap(e) {
        return true;
    }
}

/* ---------- Pausa ---------- */
function menuPausa(c) {
    var m = new WatchUi.Menu2({:title => "En pausa"});
    m.addItem(new WatchUi.MenuItem("Seguir", null, :seguir, {}));
    m.addItem(new WatchUi.MenuItem("Guardar", null, :guardar, {}));
    m.addItem(new WatchUi.MenuItem("Descartar", null, :descartar, {}));
    WatchUi.pushView(m, new PausaDelegate(c), WatchUi.SLIDE_UP);
}

class PausaDelegate extends WatchUi.Menu2InputDelegate {
    var c;

    function initialize(carrera) {
        Menu2InputDelegate.initialize();
        me.c = carrera;
    }

    function onSelect(item) {
        var id = item.getId();
        if (id == :descartar) {
            var m = new WatchUi.Menu2({:title => "¿Descartar?"});
            m.addItem(new WatchUi.MenuItem("No, volver", null, :volver, {}));
            m.addItem(new WatchUi.MenuItem("Sí, descartar", "Se pierde", :seguro, {}));
            WatchUi.switchToView(m, new PausaDelegate(me.c), WatchUi.SLIDE_LEFT);
            return;
        }
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        if (id == :seguir) { me.c.empieza(); }
        else if (id == :guardar) { me.c.guarda(); }
        else if (id == :seguro) { me.c.descarta(); }
    }
}
