package app.zancada;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/** Sigue vivo con la pantalla apagada: escucha al reloj y dice los avisos. */
public final class Servicio extends Service {
    static final String ACTIVAR = "activar", PROBAR = "probar", MINUTO = "minuto", PARAR = "parar";
    private static final String ESPERANDO = "Esperando. Elige la sesión en el reloj";
    private static final long OLVIDO = 3 * 3600 * 1000L;      // sin avisos en 3 horas, se apaga sola
    private static final int TARDE = 15;            // segundos: un aviso más viejo ya no sirve

    // Lo que enseña la pantalla
    static boolean activo;
    static String reloj = "Sin activar", voz = "Apagada", ultimo = "Ninguno todavía";
    static Runnable alCambiar;

    private final Handler hilo = new Handler(Looper.getMainLooper());
    private Voz habla;
    private Escucha escucha;
    private PowerManager.WakeLock despierto;
    private int prueba;
    private final Runnable olvidada = this::stopSelf;
    private final Runnable probando = this::pasoDePrueba;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onCreate() {
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel("voz", "Voz activa", NotificationManager.IMPORTANCE_LOW));
        habla = new Voz(this, e -> { voz = e; avisa(); });
        voz = "Preparando";
        activo = true;
    }

    @Override public int onStartCommand(Intent i, int f, int id) {
        String que = i == null ? null : i.getAction();
        if (PARAR.equals(que)) { stopSelf(); return START_NOT_STICKY; }
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, nota(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(1, nota());
        if (despierto == null) {
            despierto = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "zancada:voz");
            despierto.acquire(12 * 3600 * 1000L);
        }
        cuentaAtras();
        if (escucha == null) escucha();
        if (PROBAR.equals(que)) di(Frases.de(ejemplo(0)));
        if (MINUTO.equals(que)) { prueba = 0; hilo.removeCallbacks(probando); hilo.postDelayed(probando, 5000); }
        avisa();
        return START_STICKY;
    }

    private void pasoDePrueba() {
        di(Frases.de(ejemplo(prueba)));
        if (++prueba < 4) hilo.postDelayed(probando, 15000);
    }

    private Notification nota() {
        PendingIntent abre = PendingIntent.getActivity(this, 0, new Intent(this, Principal.class), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent para = PendingIntent.getService(this, 1, new Intent(this, Servicio.class).setAction(PARAR), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, "voz").setSmallIcon(R.drawable.aviso).setContentTitle("Zancada te guía con la voz")
            .setContentIntent(abre).setOngoing(true).addAction(new Notification.Action.Builder(null, "Parar", para).build()).build();
    }

    /* ---------- Reloj ---------- */
    private void escucha() {
        try { escucha = new Escucha(Escucha.PUERTO, m -> hilo.post(() -> llega(m))); reloj = ESPERANDO; }
        catch (IOException e) { reloj = "No puedo escuchar al reloj. Para la voz y actívala otra vez"; }
    }

    private void llega(Map<String, Integer> m) {
        if (!activo) return;
        cuentaAtras();
        reloj = "Conectado";
        String frase = Frases.de(m);
        int hora = Frases.n(m, "x");
        if (frase == null || (Frases.n(m, "q") == Frases.KILOMETRO && !cadaKm(this))) { avisa(); return; }
        if (hora > 0 && System.currentTimeMillis() / 1000 - hora > TARDE) { ultimo = "Llegó tarde: " + frase; avisa(); return; }
        di(frase);
    }

    private void cuentaAtras() { hilo.removeCallbacks(olvidada); hilo.postDelayed(olvidada, OLVIDO); }

    private void di(String frase) {
        if (habla == null) return;
        ultimo = frase; avisa();
        habla.di(frase);
    }

    private static Map<String, Integer> ejemplo(int n) {
        int[][] v = {{Frases.PASADO, 162, 3}, {Frases.DENTRO, 141, 2}, {Frases.CORTO, 112, 1}, {Frases.FIN, 140, 2}};
        Map<String, Integer> m = new HashMap<>();
        m.put("q", v[n][0]); m.put("h", v[n][1]); m.put("z", v[n][2]); m.put("o", 1); m.put("a", 2); m.put("b", 2); m.put("c", 1);
        return m;
    }

    static boolean cadaKm(Context c) { return c.getSharedPreferences("voz", MODE_PRIVATE).getBoolean("km", true); }
    private static void avisa() { if (alCambiar != null) alCambiar.run(); }

    @Override public void onDestroy() {
        activo = false;
        hilo.removeCallbacksAndMessages(null);
        habla.cierra(); habla = null;
        if (escucha != null) escucha.cierra();
        if (despierto != null && despierto.isHeld()) despierto.release();
        reloj = "Sin activar"; voz = "Apagada"; avisa();
    }
}
