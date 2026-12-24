// Zancada · voz: manda cada aviso a la app «Zancada Voz» del móvil, que lo dice por los auriculares.
// Si no está, no pasa nada: el reloj avisa igual con vibración y pantalla.
import Toybox.Communications;
import Toybox.Lang;
import Toybox.Time;

const ATASCO = 10;          // segundos sin respuesta del móvil antes de probar con otro aviso

class Voz extends Communications.ConnectionListener {
    var saliendo = null;    // hora del aviso que está en camino
    var espera = null;      // solo el último: uno viejo ya no sirve

    function initialize() {
        ConnectionListener.initialize();
    }

    function manda(m) {
        var hora = Time.now().value();
        m.put("x", hora);
        if (me.saliendo != null && hora - me.saliendo < ATASCO) {
            me.espera = m;
            return;
        }
        me.saliendo = hora;
        me.espera = null;
        // Un fallo del Bluetooth no puede parar la carrera
        try { Communications.transmit(m, null, me); } catch (e) { me.saliendo = null; }
    }

    function sigue() {
        me.saliendo = null;
        var m = me.espera;
        me.espera = null;
        if (m != null && Time.now().value() - m["x"] < ATASCO) { me.manda(m); }
    }

    function onComplete() { me.sigue(); }
    function onError() { me.sigue(); }
}
