// Zancada · buzón: trae la sesión preparada en la app y le devuelve el resumen. Va por el móvil o por wifi.
// Lo que no se puede enviar se guarda en el reloj y sale la próxima vez que se abre la app.
import Toybox.Application.Storage;
import Toybox.Communications;
import Toybox.Lang;
import Toybox.System;
import Toybox.Time;
import Toybox.Timer;
import Toybox.WatchUi;

const SIN_MIRAR = 0;
const MIRANDO = 1;
const AL_DIA = 2;
const SIN_RED = 3;

class Buzon {
    var estado = SIN_MIRAR;
    var codigo = null;          // el que se escribe en la app para vincular
    var fallo = null;           // por qué no se puede vincular
    var enviando = null;        // id del resultado que está saliendo
    var espera;
    var clave = null;           // provisional, hasta que la app confirma

    function initialize() {
        me.espera = new Timer.Timer();
    }

    function hay() { return BUZON.length() > 0; }
    function vinculado() { return Storage.getValue("clave") != null; }
    function sesion() { return Storage.getValue("sesion"); }
    function pendientes() {
        var p = Storage.getValue("pendientes");
        return p == null ? [] : p;
    }

    function pide(metodo, ruta, datos, llave, respuesta) {
        var cab = {"Content-Type" => Communications.REQUEST_CONTENT_TYPE_JSON};
        if (llave != null) { cab.put("Authorization", "Bearer " + llave); }
        Communications.makeWebRequest(BUZON + ruta, datos, {
            :method => metodo, :headers => cab, :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
        }, respuesta);
    }

    /* ---------- Resultados y sesión ---------- */
    // Primero sale lo pendiente y luego se pregunta por la sesión
    function mira() {
        if (!me.hay() || !me.vinculado() || me.estado == MIRANDO) { return; }
        me.estado = MIRANDO;
        me.sigue();
    }

    function sigue() {
        var p = me.pendientes();
        var llave = Storage.getValue("clave");
        if (p.size() > 0) {
            me.enviando = p[0]["id"];
            me.pide(Communications.HTTP_REQUEST_METHOD_POST, "/resultado", p[0], llave, method(:enEnviado));
        } else {
            me.pide(Communications.HTTP_REQUEST_METHOD_GET, "/sesion", null, llave, method(:enSesion));
        }
    }

    function enEnviado(cod as Number, datos as Null or Dictionary or String) as Void {
        // 400: el buzón no lo entiende y no lo entenderá nunca; no puede atascar a los demás
        if (cod == 200 || cod == 400) {
            var quedan = [];
            var p = me.pendientes();
            for (var k = 0; k < p.size(); k += 1) {
                if (!p[k]["id"].equals(me.enviando)) { quedan.add(p[k]); }
            }
            Storage.setValue("pendientes", quedan);
            me.sigue();
        } else {
            me.acaba(cod);
        }
    }

    function enSesion(cod as Number, datos as Null or Dictionary or String) as Void {
        if (cod == 200 && datos instanceof Dictionary) {
            var s = datos["sesion"];
            // La que ya se ha corrido no se vuelve a ofrecer
            if (s == null || s["id"].equals(Storage.getValue("hecha"))) { Storage.deleteValue("sesion"); }
            else { Storage.setValue("sesion", s); }
        }
        me.acaba(cod);
    }

    function acaba(cod) {
        me.enviando = null;
        me.estado = cod == 200 ? AL_DIA : SIN_RED;
        if (cod == 401) { me.olvida(); }        // desvinculado desde la app
        WatchUi.requestUpdate();
    }

    // Una carrera guardada: al almacén del reloj antes que nada
    function apunta(resultado, idSesion) {
        if (idSesion != null) {
            Storage.setValue("hecha", idSesion);
            Storage.deleteValue("sesion");
        }
        if (!me.hay() || !me.vinculado()) { return; }
        var p = me.pendientes();
        p.add(resultado);
        while (p.size() > 20) { p = p.slice(1, null); }
        Storage.setValue("pendientes", p);
    }

    function olvida() {
        Storage.deleteValue("clave");
        Storage.deleteValue("sesion");
        Storage.deleteValue("pendientes");
        me.estado = SIN_MIRAR;
    }

    /* ---------- Vincular ---------- */
    function vincula() {
        me.codigo = null;
        me.fallo = null;
        me.pide(Communications.HTTP_REQUEST_METHOD_POST, "/vincular", {}, null, method(:enCodigo));
    }

    function enCodigo(cod as Number, datos as Null or Dictionary or String) as Void {
        if (cod == 200 && datos instanceof Dictionary) {
            me.codigo = datos["codigo"];
            me.clave = datos["clave"];
            me.espera.start(method(:pregunta), 5000, true);
        } else {
            me.fallo = cod == 409 ? "Ya hay un reloj vinculado" : (cod < 0 ? "Sin conexión" : "Prueba más tarde");
        }
        WatchUi.requestUpdate();
    }

    function pregunta() as Void {
        me.pide(Communications.HTTP_REQUEST_METHOD_GET, "/vinculo", null, me.clave, method(:enVinculo));
    }

    function enVinculo(cod as Number, datos as Null or Dictionary or String) as Void {
        if (me.codigo == null) { return; }
        if (cod == 200 && datos instanceof Dictionary && datos["listo"] == true) {
            Storage.setValue("clave", me.clave);
            me.dejaDeVincular();
            me.mira();
        } else if (cod == 401) {
            me.dejaDeVincular();
            me.fallo = "El código ha caducado";
        }
        WatchUi.requestUpdate();
    }

    function dejaDeVincular() {
        me.espera.stop();
        me.codigo = null;
        me.clave = null;
    }
}
