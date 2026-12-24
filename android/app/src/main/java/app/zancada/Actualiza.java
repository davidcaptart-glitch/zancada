package app.zancada;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import org.json.JSONObject;

/**
 * La app se actualiza sola desde la página de descarga: baja la versión nueva, comprueba su huella y la instala al salir de la app.
 * Android solo la acepta si está firmada con la misma clave que la instalada.
 */
public final class Actualiza extends BroadcastReceiver {
    private static final String SITIO = "https://davidcaptart-glitch.github.io/zancada/landing/";
    private static final long CADA = 3 * 3600 * 1000L;
    private static final int TOPE = 60 * 1024 * 1024;
    private static final Handler PANTALLA = new Handler(Looper.getMainLooper());

    static String pruebas;          // otra dirección, solo en la versión de desarrollo
    static int nueva;               // versión bajada y comprobada; 0 si no hay
    static String estado = "";      // lo que enseña Ajustes
    private static long mirado;
    private static boolean ocupada;

    static int actual(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode; } catch (PackageManager.NameNotFoundException e) { return 0; }
    }
    static boolean permiso(Context c) { return c.getPackageManager().canRequestPackageInstalls(); }
    private static File archivo(Context c) { return new File(c.getCacheDir(), "nueva.apk"); }

    /** Mira si hay versión nueva y la baja. Con «ya», aunque se haya mirado hace poco. */
    static void mira(Context cc, boolean ya) {
        Context c = cc.getApplicationContext();
        if (ocupada || nueva > 0 || (!ya && System.currentTimeMillis() - mirado < CADA)) return;
        ocupada = true;
        if (ya) cuenta("Buscando…");
        new Thread(() -> {
            int v = 0; String e;
            try {
                boolean dev = (c.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
                String sitio = dev && pruebas != null ? pruebas : SITIO;
                ByteArrayOutputStream b = new ByteArrayOutputStream();
                baja(sitio + "version.json?t=" + System.currentTimeMillis(), b, 4096);
                JSONObject o = new JSONObject(b.toString("UTF-8"));
                int hay = o.getInt("version");
                if (hay > actual(c)) {
                    File f = archivo(c);
                    try (OutputStream s = new FileOutputStream(f)) { baja(sitio + "zancada.apk?v=" + hay, s, TOPE); }
                    if (!huella(f).equalsIgnoreCase(o.getString("sha256"))) { f.delete(); throw new IOException("huella"); }
                    v = hay; e = "";
                } else e = "Tienes la última versión.";
                mirado = System.currentTimeMillis();
            } catch (Exception x) { e = "No he podido mirar si hay versión nueva."; }
            int vv = v; String ee = e;
            PANTALLA.post(() -> { nueva = vv; ocupada = false; cuenta(ee); });
        }, "actualiza").start();
    }

    private static void baja(String url, OutputStream o, int tope) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setConnectTimeout(10000); h.setReadTimeout(20000); h.setUseCaches(false);
        try {
            if (h.getResponseCode() != 200) throw new IOException("respuesta " + h.getResponseCode());
            try (InputStream i = h.getInputStream()) {
                byte[] b = new byte[16384]; int total = 0;
                for (int n; (n = i.read(b)) > 0; o.write(b, 0, n)) if ((total += n) > tope) throw new IOException("demasiado grande");
            }
        } finally { h.disconnect(); }
    }

    private static String huella(File f) throws Exception {
        MessageDigest d = MessageDigest.getInstance("SHA-256");
        try (InputStream i = new FileInputStream(f)) { byte[] b = new byte[16384]; for (int n; (n = i.read(b)) > 0; ) d.update(b, 0, n); }
        StringBuilder s = new StringBuilder();
        for (byte x : d.digest()) s.append(String.format("%02x", x));
        return s.toString();
    }

    /** Instala la versión bajada. Desde Android 12 lo hace sin preguntar; antes, Android pide confirmarlo. */
    static void instala(Context cc) {
        Context c = cc.getApplicationContext();
        File f = archivo(c);
        if (nueva == 0 || !f.exists() || !permiso(c)) return;
        PackageInstaller p = c.getPackageManager().getPackageInstaller();
        try {
            PackageInstaller.SessionParams q = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            q.setAppPackageName(c.getPackageName());
            if (Build.VERSION.SDK_INT >= 31) q.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            int id = p.createSession(q);
            try (PackageInstaller.Session s = p.openSession(id)) {
                try (OutputStream o = s.openWrite("zancada", 0, f.length()); InputStream i = new FileInputStream(f)) {
                    byte[] b = new byte[16384]; for (int n; (n = i.read(b)) > 0; ) o.write(b, 0, n);
                    s.fsync(o);
                }
                int m = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                s.commit(PendingIntent.getBroadcast(c, 3, new Intent(c, Actualiza.class), m).getIntentSender());
            }
        } catch (IOException | RuntimeException e) { cuenta("No se ha podido instalar la versión nueva."); }
    }

    @Override public void onReceive(Context c, Intent i) {
        int r = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (r == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent pide = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (pide != null) try { c.startActivity(pide.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (RuntimeException e) { /* se ofrece otra vez en Ajustes */ }
        } else if (r != PackageInstaller.STATUS_SUCCESS && r != PackageInstaller.STATUS_FAILURE_ABORTED) cuenta("No se ha podido instalar la versión nueva.");
    }

    private static void cuenta(String e) { estado = e; if (Servicio.alCambiar != null) Servicio.alCambiar.run(); }
}
