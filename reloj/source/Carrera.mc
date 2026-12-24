// Zancada · la carrera en marcha: grabación, sensores, reloj de un segundo y vibración.
import Toybox.Activity;
import Toybox.ActivityRecording;
import Toybox.Attention;
import Toybox.Lang;
import Toybox.Position;
import Toybox.Sensor;
import Toybox.System;
import Toybox.Time;
import Toybox.Timer;
import Toybox.UserProfile;
import Toybox.WatchUi;

const LISTA = 0;
const EN_MARCHA = 1;
const EN_PAUSA = 2;
const GUARDADA = 3;
const DESCARTADA = 4;

const SEGUNDOS_AVISO = 5;   // lo que dura el aviso a pantalla completa
const SEGUNDOS_FIN = 12;    // el de objetivo cumplido, más largo

class Carrera {
    var estado = LISTA;
    var motor;
    var titulo;
    var grabacion = null;
    var cronometro;
    var pulso = null;
    var metros = 0.0;
    var pulsoMedio = null;
    var pagina = 0;         // 0: paso actual; 1: cómo va la carrera
    var gps = Position.QUALITY_NOT_AVAILABLE;
    var aviso = NADA;
    var avisoTexto = "";
    var avisoQueda = 0;
    var fallo = false;      // no se ha podido guardar
    var id;                 // de la sesión de la app; null en las de ejemplo
    var inicio = null;      // segundos desde 1970
    var enviada = null;     // id del resultado
    var voz;
    var kmDichos = 0;

    function initialize(titulo_, pasos, id_) {
        me.titulo = titulo_;
        me.id = id_;
        me.motor = new Motor(pasos, UserProfile.getHeartRateZones(UserProfile.HR_ZONE_SPORT_RUNNING));
        me.cronometro = new Timer.Timer();
        me.voz = new Voz();
        me.voz.manda({"q" => HOLA});
        // El GPS y el pulso arrancan antes de empezar, para salir ya con señal
        Position.enableLocationEvents(Position.LOCATION_CONTINUOUS, method(:enPosicion));
        Sensor.setEnabledSensors([Sensor.SENSOR_HEARTRATE]);
        Sensor.enableSensorEvents(method(:enSensor));
        me.cronometro.start(method(:segundo), 1000, true);
    }

    function enPosicion(info as Position.Info) as Void {
        me.gps = info.accuracy;
    }

    function enSensor(info as Sensor.Info) as Void {
        me.pulso = info.heartRate;
    }

    function hayGps() {
        return me.gps != null && me.gps >= Position.QUALITY_USABLE;
    }

    function empieza() {
        if (me.grabacion == null) {
            me.grabacion = ActivityRecording.createSession({
                :name => "Zancada", :sport => Activity.SPORT_RUNNING, :subSport => Activity.SUB_SPORT_GENERIC
            });
        }
        var primera = me.estado == LISTA;
        me.grabacion.start();
        me.estado = EN_MARCHA;
        if (primera) {
            me.inicio = Time.now().value();
            me.avisa(CAMBIO, cambioTexto(null, me.motor.paso()));
            me.dice(CAMBIO, null);
        } else {
            me.motor.olvida();
            me.vibra([[60, 200]]);
            me.dice(SIGUE, null);
        }
        WatchUi.requestUpdate();
    }

    function pausa() {
        if (me.estado != EN_MARCHA) { return; }
        me.grabacion.stop();
        me.estado = EN_PAUSA;
        me.avisoQueda = 0;
        me.vibra([[60, 200]]);
        me.dice(PAUSA, null);
        WatchUi.requestUpdate();
    }

    function guarda() {
        me.fallo = !me.grabacion.save();
        if (!me.fallo) {
            me.grabacion = null;
            me.estado = GUARDADA;
            me.apaga();
            me.apunta();
            app().buzon.mira();
        }
        WatchUi.requestUpdate();
    }

    // El resumen que va a la app: ni recorrido ni datos por segundo
    function apunta() {
        if (me.motor.t < 1) { return; }
        me.enviada = me.inicio.toString();
        var r = {"id" => me.enviada, "inicio" => me.inicio, "tz" => System.getClockTime().timeZoneOffset / 60,
            "seg" => me.motor.t, "total" => Time.now().value() - me.inicio, "cumplido" => me.motor.acabada && !me.motor.saltado};
        if (me.id != null) { r.put("sesion", me.id); }
        if (me.metros > 0) { r.put("metros", me.metros.toNumber()); }
        if (me.pulsoMedio != null) { r.put("pulso", me.pulsoMedio); }
        app().buzon.apunta(r, me.id);
    }

    function descarta() {
        me.grabacion.discard();
        me.grabacion = null;
        me.estado = DESCARTADA;
        me.apaga();
        WatchUi.requestUpdate();
    }

    function pasoSiguiente() {
        if (me.estado != EN_MARCHA) { return; }
        var antes = me.motor.paso();
        me.cuenta(me.motor.salta(), antes);
        WatchUi.requestUpdate();
    }

    function apaga() {
        me.cronometro.stop();
        Position.enableLocationEvents(Position.LOCATION_DISABLE, method(:enPosicion));
        Sensor.enableSensorEvents(null);
        Sensor.setEnabledSensors([]);
    }

    // La app se cierra: lo corrido no se pierde
    function cierra() {
        if (me.grabacion != null) {
            if (me.grabacion.isRecording()) { me.grabacion.stop(); }
            if (me.grabacion.save()) { me.apunta(); }
            me.grabacion = null;
        }
        if (me.estado < GUARDADA) { me.apaga(); }
    }

    function segundo() as Void {
        if (me.avisoQueda > 0) { me.avisoQueda = me.avisoQueda - 1; }
        if (me.estado == EN_MARCHA) {
            var info = Activity.getActivityInfo();
            if (info != null && info.timerTime != null) {
                if (info.currentHeartRate != null) { me.pulso = info.currentHeartRate; }
                if (info.averageHeartRate != null) { me.pulsoMedio = info.averageHeartRate; }
                if (info.elapsedDistance != null) { me.metros = info.elapsedDistance; }
                var antes = me.motor.paso();
                // Sin señal no hay ritmo que juzgar: se pasa la distancia solo si el GPS es fiable
                me.cuenta(me.motor.avanza(info.timerTime / 1000, me.hayGps() ? info.elapsedDistance : null, me.pulso), antes);
            }
        }
        // Un aviso que ya no es verdad se quita antes de tiempo
        var lado = me.motor.lado;
        if ((me.aviso == DENTRO && lado != 0) || (me.aviso == PASADO && lado <= 0) || (me.aviso == CORTO && lado >= 0)) {
            me.avisoQueda = 0;
        }
        WatchUi.requestUpdate();
    }

    function dice(que, antes) {
        me.voz.manda(mensaje(que, me.motor, antes, me.metros, me.pulsoMedio));
    }

    function cuenta(que, antes) {
        // Si en el mismo segundo hay un aviso, el kilómetro se calla
        var km = (me.metros / 1000).toNumber();
        if (que != NADA) { me.dice(que, antes); }
        else if (km > me.kmDichos) { me.dice(KILOMETRO, null); }
        if (km > me.kmDichos) { me.kmDichos = km; }
        if (que == PASADO) { me.avisa(que, "Baja"); }
        else if (que == CORTO) { me.avisa(que, "Sube"); }
        else if (que == DENTRO) { me.avisa(que, "Bien"); }
        else if (que == FIN) { me.avisa(que, me.motor.saltado ? "Sesión acabada" : "¡Objetivo!"); }
        else if (que == CAMBIO) { me.avisa(que, cambioTexto(antes, me.motor.paso())); }
    }

    function avisa(que, texto) {
        me.aviso = que;
        me.avisoTexto = texto;
        me.avisoQueda = que == FIN ? SEGUNDOS_FIN : SEGUNDOS_AVISO;
        me.enciende();
        if (que == PASADO) { me.vibra([[100, 200], [0, 150], [100, 200]]); }
        else if (que == CORTO) { me.vibra([[100, 900]]); }
        else if (que == DENTRO) { me.vibra([[60, 200]]); }
        else if (que == FIN) { me.vibra([[100, 700], [0, 250], [100, 700], [0, 250], [100, 700]]); }
        else { me.vibra([[100, 300], [0, 200], [100, 300], [0, 200], [100, 300]]); }
    }

    // El reloj no deja tener la pantalla encendida más de un minuto seguido: entonces lanza un error, que no puede parar la carrera
    function enciende() {
        if (!(Attention has :backlight)) { return; }
        try { Attention.backlight(true); } catch (e) { }
    }

    // Parejas [fuerza en %, milisegundos]
    function vibra(golpes) {
        if (!(Attention has :vibrate)) { return; }
        var perfil = [] as Array<Attention.VibeProfile>;
        for (var k = 0; k < golpes.size(); k += 1) {
            perfil.add(new Attention.VibeProfile(golpes[k][0], golpes[k][1]));
        }
        Attention.vibrate(perfil);
    }
}
