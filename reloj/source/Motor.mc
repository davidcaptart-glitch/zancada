// Zancada · motor de la sesión: pasos, avance y avisos. No toca la pantalla ni los sensores.
// tests/reloj.js lo prueba fuera del reloj; por eso usa siempre «me.» y evita las divisiones entre enteros.
import Toybox.Lang;

// Cómo se mide un paso
const POR_TIEMPO = 0;       // total en segundos
const POR_DISTANCIA = 1;    // total en metros
// Qué se vigila: una sola cosa por paso, para no dar avisos que se contradigan
const SIN_OBJETIVO = 0;
const POR_PULSO = 1;        // de la zona a la zona b
const POR_RITMO = 2;        // a = más rápido, b = más lento (segundos por km)
// Lo que cuenta el motor
const NADA = 0;
const PASADO = 1;           // por encima: baja
const CORTO = 2;            // por debajo: sube
const DENTRO = 3;           // ha vuelto al objetivo
const CAMBIO = 4;           // empieza otro paso
const FIN = 5;              // sesión completa
// Además, para la voz del móvil
const KILOMETRO = 6;
const PAUSA = 7;
const SIGUE = 8;
// Tiempos en segundos. Valores propios, para ajustar corriendo
const FUERA_RITMO = 10;     // seguido fuera antes de avisar
const FUERA_PULSO = 20;
const REPETIR = 45;         // entre dos avisos iguales del mismo paso
const VUELTA = 3;            // seguido dentro antes de decir «Bien»
const VENTANA = 15;         // el ritmo es la media de estos segundos: el GPS da saltos
const MARGEN_RITMO = 20;    // al empezar un paso no se juzga
const MARGEN_SUBIR = 90;    // el pulso tarda en subir
const MARGEN_BAJAR = 60;    // y en bajar

class Paso {
    var nombre;
    var medida;
    var total;
    var objetivo;
    var a;
    var b;
    var nivel;              // 1 a 5: para decir «sube» o «baja» al cambiar

    function initialize(nombre_, medida_, total_, objetivo_, a_, b_, nivel_) {
        me.nombre = nombre_;
        me.medida = medida_;
        me.total = total_;
        me.objetivo = objetivo_;
        me.a = a_;
        me.b = b_;
        me.nivel = nivel_;
    }
}

class Motor {
    var pasos;
    var zonas;              // 6 límites de pulso del perfil, o null
    var i = 0;
    var t0 = 0;             // tiempo y distancia al empezar el paso
    var d0 = 0.0;
    var t = 0;
    var d = 0.0;
    var pulso = null;
    var velocidad = null;   // media reciente, en m/s
    var tiempos = [];
    var metros = [];
    var lado = 0;           // -1 por debajo, 0 dentro, 1 por encima
    var desde = 0;          // cuándo empezó a estar fuera
    var ultimo = -1000;     // último aviso, y hacia qué lado fue
    var ultimoLado = 0;
    var dentro = 0;         // segundos seguidos en el objetivo
    var avisado = false;
    var acabada = false;
    var saltado = false;    // se ha saltado algún paso con el botón
    var bajando = false;    // el paso anterior era más intenso
    var gracia = 0;         // el margen cuenta desde aquí: inicio del paso o vuelta de una pausa

    function initialize(pasos_, zonas_) {
        me.pasos = pasos_;
        me.zonas = zonas_;
    }

    function paso() {
        return me.acabada ? null : me.pasos[me.i];
    }

    // Lo que falta del paso, en segundos o en metros
    function falta() {
        var p = me.paso();
        if (p == null) { return 0; }
        var hecho = p.medida == POR_TIEMPO ? me.t - me.t0 : me.d - me.d0;
        return hecho >= p.total ? 0 : p.total - hecho;
    }

    // Límites del objetivo [mínimo, máximo] en pulsaciones o en m/s; null si no hay nada que vigilar
    function limites() {
        var p = me.paso();
        if (p == null || p.objetivo == SIN_OBJETIVO) { return null; }
        if (p.objetivo == POR_RITMO) { return [1000.0 / p.b, 1000.0 / p.a]; }
        if (me.zonas == null || me.zonas.size() < 6) { return null; }
        return [me.zonas[p.a - 1], me.zonas[p.b]];
    }

    function valor() {
        var p = me.paso();
        if (p == null) { return null; }
        return p.objetivo == POR_RITMO ? me.velocidad : (p.objetivo == POR_PULSO ? me.pulso : null);
    }

    // Una lectura por segundo con el cronómetro en marcha. Devuelve lo que hay que avisar
    function avanza(t_, d_, pulso_) {
        me.t = t_;
        if (d_ != null) { me.d = d_; }
        me.pulso = pulso_;
        me.mideRitmo(d_);
        if (me.acabada) { return NADA; }
        if (me.falta() <= 0) { return me.siguiente(); }
        return me.vigila();
    }

    // Con el botón. Quien se salta pasos acaba la sesión, pero no cumple el objetivo
    function salta() {
        if (me.acabada) { return NADA; }
        me.saltado = true;
        return me.siguiente();
    }

    // Pasa al paso siguiente
    function siguiente() {
        if (me.acabada) { return NADA; }
        var antes = me.pasos[me.i].nivel;
        me.t0 = me.t;
        me.d0 = me.d;
        me.ultimo = -1000;
        me.olvida();
        if (me.i + 1 >= me.pasos.size()) {
            me.acabada = true;
            return FIN;
        }
        me.i = me.i + 1;
        me.bajando = me.pasos[me.i].nivel < antes;
        return CAMBIO;
    }

    // Tras una pausa o al cambiar de paso, lo medido antes ya no sirve
    function olvida() {
        me.gracia = me.t;
        me.lado = 0;
        me.avisado = false;
        me.dentro = 0;
        me.tiempos = [];
        me.metros = [];
        me.velocidad = null;
    }

    function mideRitmo(d_) {
        if (d_ == null) {           // sin GPS no se adivina
            me.velocidad = null;
            me.tiempos = [];
            me.metros = [];
            return;
        }
        me.tiempos.add(me.t);
        me.metros.add(d_);
        while (me.tiempos.size() > 2 && me.t - me.tiempos[0] > VENTANA) {
            me.tiempos = me.tiempos.slice(1, null);
            me.metros = me.metros.slice(1, null);
        }
        var seg = me.t - me.tiempos[0];
        me.velocidad = seg >= 5 ? (d_ - me.metros[0]).toFloat() / seg : null;
    }

    function vigila() {
        var p = me.paso();
        var lim = me.limites();
        var v = me.valor();
        if (lim == null || v == null) {
            me.lado = 0;
            return NADA;
        }
        var ahora = v < lim[0] ? -1 : (v > lim[1] ? 1 : 0);
        var llevo = me.t - me.gracia;
        var margen = MARGEN_RITMO;
        if (p.objetivo == POR_PULSO) {
            margen = ahora < 0 ? MARGEN_SUBIR : (me.bajando ? MARGEN_BAJAR : MARGEN_RITMO);
        }
        if (ahora == 0) {
            me.lado = 0;
            me.dentro = me.dentro + 1;
            if (me.avisado && me.dentro >= VUELTA) {
                me.avisado = false;
                return DENTRO;
            }
            return NADA;
        }
        me.dentro = 0;
        if (ahora != me.lado) {
            me.lado = ahora;
            me.desde = me.t;
        }
        if (llevo < margen) {
            me.desde = me.t;        // el margen no cuenta como tiempo fuera
            return NADA;
        }
        var espera = p.objetivo == POR_RITMO ? FUERA_RITMO : FUERA_PULSO;
        if (me.t - me.desde < espera || (ahora == me.ultimoLado && me.t - me.ultimo < REPETIR)) { return NADA; }
        me.ultimo = me.t;
        me.ultimoLado = ahora;
        me.avisado = true;
        return ahora > 0 ? PASADO : CORTO;
    }
}

/* ---------- Textos ---------- */
function reloj(seg) {
    var s = seg.toNumber();
    var h = (s / 3600).toNumber();
    var m = ((s % 3600) / 60).toNumber();
    var ss = (s % 60).format("%02d");
    return h > 0 ? h.toString() + ":" + m.format("%02d") + ":" + ss : m.toString() + ":" + ss;
}

function ritmo(mps) {
    // Más lento que 20 min/km es estar parado
    return mps == null || mps < 0.84 ? "--:--" : reloj(1000.0 / mps + 0.5);
}

// Metros por segundo de toda la carrera; null si aún no hay nada que contar
function media(metros, seg) {
    return metros == null || seg == null || seg < 1 || metros < 10 ? null : metros.toFloat() / seg;
}

function km(metros) {
    return (metros / 1000.0).format("%.2f") + " km";
}

function objetivoTexto(p) {
    if (p.objetivo == POR_PULSO) { return "Z" + p.a.toString() + (p.b > p.a ? "-" + p.b.toString() : ""); }
    if (p.objetivo == POR_RITMO) { return reloj(p.a) + "-" + reloj(p.b); }
    return "libre";
}

// Lo que se lee al empezar un paso: «Sube a Z4», «Baja a Z2»
function cambioTexto(antes, p) {
    if (p.objetivo == SIN_OBJETIVO) { return "Ahora, libre"; }
    var que = antes == null || p.nivel == antes.nivel ? "Ahora, " : (p.nivel > antes.nivel ? "Sube a " : "Baja a ");
    return que + objetivoTexto(p);
}

// Zona de pulso, de 1 a 5; 0 si está por debajo de la primera o no se sabe
function zonaDe(pulso, zonas) {
    if (pulso == null || zonas == null || zonas.size() < 6 || pulso < zonas[0]) { return 0; }
    for (var z = 1; z < 5; z += 1) {
        if (pulso <= zonas[z]) { return z; }
    }
    return 5;
}

// Lo que se manda al móvil para que lo diga. Claves cortas: va por Bluetooth. Lo lee Frases.java
function mensaje(que, motor, antes, metros, pulsoMedio) {
    var p = motor.paso();
    var m = {};
    m.put("q", que);
    if (que == KILOMETRO) {
        m.put("k", (metros / 1000).toNumber());
        ponRitmo(m, media(metros, motor.t));
        if (pulsoMedio != null) { m.put("h", pulsoMedio); }
        return m;
    }
    if (que == FIN) { m.put("c", motor.saltado ? 0 : 1); }
    if (p == null) { return m; }
    m.put("o", p.objetivo);
    m.put("a", p.a);
    m.put("b", p.b);
    if (que == CAMBIO) {
        m.put("m", p.medida);
        m.put("n", p.total.toNumber());
        m.put("g", antes == null || p.nivel == antes.nivel ? 0 : (p.nivel > antes.nivel ? 1 : -1));
    } else if (p.objetivo == POR_PULSO && motor.pulso != null) {
        m.put("h", motor.pulso);
        m.put("z", zonaDe(motor.pulso, motor.zonas));
    } else if (p.objetivo == POR_RITMO) {
        ponRitmo(m, motor.velocidad);
    }
    return m;
}

function ponRitmo(m, mps) {
    if (mps != null && mps >= 0.84) { m.put("s", (1000.0 / mps + 0.5).toNumber()); }
}

function faltaTexto(motor) {
    var p = motor.paso();
    if (p == null) { return ""; }
    if (p.medida == POR_TIEMPO) { return reloj(motor.falta()); }
    var f = motor.falta();
    return f >= 1000 ? km(f) : f.toNumber().toString() + " m";
}
