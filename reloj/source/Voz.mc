// Zancada · voz: manda cada aviso a la app de Zancada del móvil, que lo dice por los auriculares.
// Pasa por Garmin Connect y no sale del móvil: 127.0.0.1 es el propio teléfono (android/.../Escucha.java).
// Si la voz no está activa, no pasa nada: el reloj avisa igual con vibración y pantalla.
import Toybox.Communications;
import Toybox.Lang;
import Toybox.Time;

const MOVIL = "http://127.0.0.1:17381/aviso";
const HOLA = 9;             // al preparar la carrera: el móvil enseña que el reloj está, sin decir nada
const ATASCO = 10;          // segundos sin respuesta del móvil antes de probar con otro aviso

class Voz {
    var saliendo = null;    // hora del aviso que está en camino
    var espera = null;      // solo el último: uno viejo ya no sirve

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
        try {
            Communications.makeWebRequest(MOVIL, m, {
                :method => Communications.HTTP_REQUEST_METHOD_GET, :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
            }, method(:enRespuesta));
        } catch (e) { me.saliendo = null; }
    }

    function enRespuesta(cod as Number, datos as Dictionary or String or Null) as Void {
        me.saliendo = null;
        var m = me.espera;
        me.espera = null;
        if (m != null && Time.now().value() - m["x"] < ATASCO) { me.manda(m); }
    }
}
