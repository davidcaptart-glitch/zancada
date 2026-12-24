package app.zancada;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.Locale;

/** Habla por encima de la música: pide a Android que la baje, dice la frase y la devuelve. */
final class Voz {
    interface Cambio { void hay(String estado); }

    private final Handler hilo = new Handler(Looper.getMainLooper());
    private final AudioManager audio;
    private final AudioFocusRequest foco;
    private final Cambio cambio;
    private TextToSpeech tts;
    private boolean lista;
    private String espera;      // lo pedido antes de que la voz esté lista
    private int turno;
    private final Runnable atasco = this::suelta;

    Voz(Context c, Cambio cambio) {
        this.cambio = cambio;
        AudioAttributes guia = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
        audio = c.getSystemService(AudioManager.class);
        foco = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
            .setAudioAttributes(guia).setOnAudioFocusChangeListener(q -> { }, hilo).build();
        tts = new TextToSpeech(c, r -> hilo.post(() -> preparada(r, guia)));
    }

    private void preparada(int r, AudioAttributes guia) {
        if (tts == null) return;
        if (r != TextToSpeech.SUCCESS) { cambio.hay("El móvil no tiene voz instalada"); return; }
        if (tts.setLanguage(new Locale("es", "ES")) < 0) { cambio.hay("Falta la voz en español: Ajustes, Texto a voz"); return; }
        tts.setAudioAttributes(guia);
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { acaba(id); }
            @Override public void onError(String id) { acaba(id); }
            @Override public void onStop(String id, boolean cortada) { acaba(id); }
        });
        lista = true;
        cambio.hay("Lista, en español");
        if (espera != null) { String f = espera; espera = null; di(f); }
    }

    /** La frase nueva sustituye a la que esté sonando: la última es la que vale. */
    void di(String frase) {
        if (!lista) { espera = frase; return; }
        // En una llamada no se concede: entonces, callada
        if (audio.requestAudioFocus(foco) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) { cambio.hay("Android no ha dejado hablar"); return; }
        cambio.hay("Lista, en español");
        String id = String.valueOf(++turno);
        // Un respiro para que la música baje y los auriculares despierten antes de la primera palabra
        tts.playSilentUtterance(350, TextToSpeech.QUEUE_FLUSH, "silencio");
        hilo.removeCallbacks(atasco);
        hilo.postDelayed(atasco, 20000);     // si la voz se atasca, la música vuelve igual
        if (tts.speak(frase, TextToSpeech.QUEUE_ADD, new Bundle(), id) != TextToSpeech.SUCCESS) acaba(id);
    }

    private void acaba(String id) {
        hilo.post(() -> { if (id.equals(String.valueOf(turno))) suelta(); });
    }

    private void suelta() {
        hilo.removeCallbacks(atasco);
        audio.abandonAudioFocusRequest(foco);
    }

    void cierra() {
        lista = false;
        if (tts != null) { tts.stop(); tts.shutdown(); tts = null; }
        suelta();
    }
}
