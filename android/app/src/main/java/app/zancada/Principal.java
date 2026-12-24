package app.zancada;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;

/** Zancada entera: la web va dentro de la app, y «ZancadaAndroid» le da la voz y los archivos. */
public final class Principal extends Activity {
    // La misma dirección que la web publicada: el buzón del reloj solo acepta esa. No se descarga: sale de los assets
    private static final String CASA = "davidcaptart-glitch.github.io", RAIZ = "/zancada/";
    private static final int ELEGIR = 1;

    private WebView web;
    private FrameLayout marco;
    private ValueCallback<Uri[]> eligiendo;
    private boolean aLaVista;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (depurable()) WebView.setWebContentsDebuggingEnabled(true);
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(true);      // para leer las copias y carreras que elijas
        web.setWebViewClient(new Paginas());
        web.setWebChromeClient(new Dialogos());
        web.addJavascriptInterface(new Puente(), "ZancadaAndroid");
        marco = new FrameLayout(this);
        marco.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        marco.setOnApplyWindowInsetsListener((v, i) -> { margenes(v, i); return i.consumeSystemWindowInsets(); });
        setContentView(marco);
        web.loadUrl("https://" + CASA + RAIZ);
        if (depurable()) Actualiza.pruebas = getIntent().getStringExtra("sitio");
    }

    private boolean depurable() { return (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0; }

    // Deja libres las barras del sistema y el teclado
    private static void margenes(View v, WindowInsets i) {
        if (Build.VERSION.SDK_INT >= 30) {
            Insets s = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            v.setPadding(s.left, s.top, s.right, s.bottom);
        } else v.setPadding(i.getSystemWindowInsetLeft(), i.getSystemWindowInsetTop(), i.getSystemWindowInsetRight(), i.getSystemWindowInsetBottom());
    }

    @Override protected void onStart() {
        super.onStart();
        aLaVista = true;
        Servicio.alCambiar = this::cuenta; cuenta();
        Actualiza.mira(this, false);
    }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    // Al salir se instala la versión nueva, si no corta nada: ni la voz, ni un formulario, ni un archivo a medio elegir
    @Override protected void onStop() {
        aLaVista = false;
        Servicio.alCambiar = null;
        if (Build.VERSION.SDK_INT >= 31 && Actualiza.nueva > 0 && !Servicio.activo && eligiendo == null)
            web.evaluateJavascript("typeof nativeIdle==='function'&&nativeIdle()", r -> { if ("true".equals(r) && !aLaVista) Actualiza.instala(this); });
        super.onStop();
    }
    @Override protected void onDestroy() { marco.removeAllViews(); web.destroy(); super.onDestroy(); }

    // Atrás: primero dentro de la app; si no queda nada, la deja en segundo plano
    @Override public void onBackPressed() {
        web.evaluateJavascript("typeof nativeBack==='function'&&nativeBack()", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }

    private void cuenta() { web.evaluateJavascript("typeof voiceChanged==='function'&&voiceChanged()", null); }

    private void manda(String que) {
        Intent i = new Intent(this, Servicio.class).setAction(que);
        if (Servicio.PARAR.equals(que)) { stopService(i); return; }
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 2);
        startForegroundService(i);
    }

    /* ---------- Páginas ---------- */
    private final class Paginas extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest p) {
            Uri u = p.getUrl();
            if (!CASA.equals(u.getHost())) return null;     // el buzón del reloj, por la red
            String ruta = u.getPath() == null ? "" : u.getPath();
            if (ruta.startsWith(RAIZ)) {
                String f = ruta.substring(RAIZ.length());
                if (f.isEmpty()) f = "index.html";
                try { return responde(200, "OK", tipo(f), getAssets().open("web/" + f)); } catch (IOException e) { /* no existe */ }
            }
            return responde(404, "No existe", "text/plain", new ByteArrayInputStream(new byte[0]));
        }

        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest p) {
            Uri u = p.getUrl();
            if (CASA.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith(RAIZ)) return false;
            // Lo de fuera se abre en el navegador, nunca aquí dentro
            if ("https".equals(u.getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { /* sin navegador */ }
            return true;
        }
    }

    private static WebResourceResponse responde(int cod, String que, String tipo, InputStream datos) {
        Map<String, String> cab = Collections.singletonMap("Cache-Control", "no-cache");
        return new WebResourceResponse(tipo, "utf-8", cod, que, cab, datos);
    }

    private static String tipo(String f) {
        String e = f.substring(f.lastIndexOf('.') + 1);
        switch (e) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "webmanifest": return "application/manifest+json";
            default: return "application/octet-stream";
        }
    }

    /* ---------- Preguntas y archivos ---------- */
    private final class Dialogos extends WebChromeClient {
        @Override public boolean onJsConfirm(WebView v, String url, String texto, JsResult r) {
            new AlertDialog.Builder(Principal.this).setMessage(texto)
                .setPositiveButton("Sí", (d, q) -> r.confirm()).setNegativeButton("Cancelar", (d, q) -> r.cancel())
                .setOnCancelListener(d -> r.cancel()).show();
            return true;
        }

        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (eligiendo != null) eligiendo.onReceiveValue(null);
            eligiendo = cb;
            // Android no conoce los FIT ni los GPX: se enseñan todos y la web comprueba lo que recibe
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            try { startActivityForResult(i, ELEGIR); return true; } catch (ActivityNotFoundException e) { eligiendo = null; return false; }
        }
    }

    @Override protected void onActivityResult(int que, int cod, Intent d) {
        if (que != ELEGIR || eligiendo == null) return;
        Uri[] sale = null;
        if (cod == RESULT_OK && d != null) {
            if (d.getClipData() != null) {
                sale = new Uri[d.getClipData().getItemCount()];
                for (int k = 0; k < sale.length; k++) sale[k] = d.getClipData().getItemAt(k).getUri();
            } else if (d.getData() != null) sale = new Uri[]{d.getData()};
        }
        eligiendo.onReceiveValue(sale);
        eligiendo = null;
    }

    /* ---------- Lo que la web puede pedir. Solo carga la web de dentro, así que nadie más llega aquí ---------- */
    private final class Puente {
        @JavascriptInterface public String estado() {
            try {
                return new JSONObject().put("activa", Servicio.activo).put("reloj", Servicio.reloj).put("voz", Servicio.voz)
                    .put("ultimo", Servicio.ultimo).put("km", Servicio.cadaKm(Principal.this))
                    .put("nueva", Actualiza.nueva).put("permiso", Actualiza.permiso(Principal.this)).put("estado", Actualiza.estado).toString();
            } catch (JSONException e) { return "{}"; }
        }
        @JavascriptInterface public void voz(boolean si) { runOnUiThread(() -> manda(si ? Servicio.ACTIVAR : Servicio.PARAR)); }
        @JavascriptInterface public void prueba(boolean larga) { runOnUiThread(() -> manda(larga ? Servicio.MINUTO : Servicio.PROBAR)); }
        @JavascriptInterface public void actualiza() {
            runOnUiThread(() -> {
                if (!Actualiza.permiso(Principal.this)) {
                    try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); } catch (ActivityNotFoundException e) { /* sin esa pantalla */ }
                } else if (Actualiza.nueva > 0) Actualiza.instala(Principal.this);
                else Actualiza.mira(Principal.this, true);
            });
        }
        @JavascriptInterface public void cadaKm(boolean si) { getSharedPreferences("voz", MODE_PRIVATE).edit().putBoolean("km", si).apply(); }

        // El fondo y los iconos de la barra, a juego con el tema elegido en Ajustes
        @JavascriptInterface public void tema(boolean oscuro) {
            runOnUiThread(() -> {
                marco.setBackgroundColor(oscuro ? 0xFF0F1312 : 0xFFEEF1F0);
                View d = getWindow().getDecorView();
                int claro = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                d.setSystemUiVisibility(oscuro ? d.getSystemUiVisibility() & ~claro : d.getSystemUiVisibility() | claro);
            });
        }

        // A la carpeta Descargas. El calendario, además, se abre para añadirlo
        @JavascriptInterface public boolean guarda(String nombre, String tipo, String texto) {
            ContentValues c = new ContentValues();
            c.put(MediaStore.Downloads.DISPLAY_NAME, nombre);
            c.put(MediaStore.Downloads.MIME_TYPE, tipo);
            Uri u = null;
            try {
                u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, c);
                if (u == null) return false;
                try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(texto.getBytes(StandardCharsets.UTF_8)); }
            } catch (IOException | RuntimeException e) {
                if (u != null) getContentResolver().delete(u, null, null);
                return false;
            }
            if ("text/calendar".equals(tipo)) {
                Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(u, tipo).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> { try { startActivity(i); } catch (RuntimeException e) { /* sin app de calendario: queda en Descargas */ } });
            }
            return true;
        }
    }
}
