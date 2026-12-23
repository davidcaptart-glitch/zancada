// Zancada · app para Garmin Venu Sq.
import Toybox.Application;
import Toybox.Lang;

class ZancadaApp extends Application.AppBase {
    var carrera = null;
    var buzon;

    function initialize() {
        AppBase.initialize();
        me.buzon = new Buzon();
    }

    // Si el sistema cierra la app a mitad, la carrera se guarda
    function onStop(state) {
        if (me.carrera != null) { me.carrera.cierra(); }
    }

    function getInitialView() {
        me.buzon.mira();
        return [new ElegirView(), new ElegirDelegate()];
    }
}
