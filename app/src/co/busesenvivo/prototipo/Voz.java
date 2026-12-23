package co.busesenvivo.prototipo;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * La voz del celular. La usan la página, con la pantalla prendida, y Viajero, con la pantalla apagada.
 * Se crea la primera vez que alguien habla, nunca al abrir la app. Todo corre en el hilo principal.
 */
final class Voz {
    static final int LARGO = 500;
    interface Oyente { void conto(JSONObject o); }
    private static class Frase {
        final String texto, id; final int silencio;
        Frase(String texto, String id, int silencio) { this.texto = texto; this.id = id; this.silencio = silencio; }
    }
    private static final String[][] IDIOMAS = { { "es", "CO" }, { "es", "US" }, { "es", "MX" }, { "es", "ES" }, { "es", "" } };
    private static final Handler PRINCIPAL = new Handler(Looper.getMainLooper());
    private static volatile String estado = "apagada";
    private static Oyente oyente;
    private static Voz una;

    /** apagada si nadie la ha usado, cargando, lista, o no si el celular no tiene voz en español. Preguntar no la enciende. */
    static String estado() { return estado; }
    static void escuchar(Oyente o) { oyente = o; }
    static boolean hayAudifonos(Context c) {
        for (AudioDeviceInfo d : ((AudioManager) c.getSystemService(Context.AUDIO_SERVICE)).getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            int t = d.getType();
            // De cable, Bluetooth (dos perfiles), USB, prótesis auditiva y Bluetooth de bajo consumo.
            if (t == 3 || t == 4 || t == 7 || t == 8 || t == 22 || t == 23 || t == 26) return true;
        }
        return false;
    }

    /** Enciende la voz sin decir nada, para que la primera frase no se demore. */
    static void preparar(Context c) { decir(c, new ArrayList<Frase>(), false); }
    /** Lo que pide la página. id: para avisarle cuándo terminó. */
    static void decir(Context c, String texto, boolean urgente, String id) {
        List<Frase> v = new ArrayList<Frase>();
        v.add(new Frase(texto, id, 0));
        decir(c, v, urgente);
    }
    /** Lo que avisa el viaje: corta lo que suene, espera a que pase el sonido de la notificación y lo repite si se pidió. */
    static void avisar(Context c, String texto, int veces, int espera) {
        List<Frase> v = new ArrayList<Frase>();
        for (int i = 0; i < veces; i++) v.add(new Frase(texto, "", i == 0 ? espera : 3000));
        decir(c, v, true);
    }
    private static void decir(final Context c, final List<Frase> v, final boolean urgente) {
        PRINCIPAL.post(new Runnable() { @Override public void run() {
            if (una == null || "no".equals(estado)) { if (una != null) una.cerrar(); una = new Voz(c.getApplicationContext()); }
            una.sumar(v, urgente);
        } });
    }
    static void callar() { PRINCIPAL.post(new Runnable() { @Override public void run() { if (una != null) una.parar(); } }); }
    /** Se cierra cuando ya no hay viaje ni pantalla. */
    static void apagar() {
        PRINCIPAL.post(new Runnable() { @Override public void run() {
            if (una == null || Principal.viva || Viajero.hay()) return;
            una.cerrar(); una = null; estado = "apagada";
        } });
    }

    private final AudioManager audio;
    private final TextToSpeech tts;
    private final List<Frase> esperan = new ArrayList<Frase>();   // lo pedido mientras carga
    private final Set<String> suenan = new LinkedHashSet<String>();
    private int cuenta;
    private boolean cerrada;
    private final AudioManager.OnAudioFocusChangeListener foco = new AudioManager.OnAudioFocusChangeListener() { @Override public void onAudioFocusChange(int c) { } };

    private Voz(Context c) {
        audio = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        estado = "cargando";
        tts = new TextToSpeech(c, new TextToSpeech.OnInitListener() {
            // Puede llamar antes de que termine el constructor: por eso se deja para después.
            @Override public void onInit(final int r) { PRINCIPAL.post(new Runnable() { @Override public void run() { if (!cerrada) cargo(r == TextToSpeech.SUCCESS && enEspanol()); } }); }
        });
        tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { fin(id, true, false); }
            @Override public void onError(String id) { fin(id, true, true); }
            @Override public void onStop(String id, boolean cortada) { fin(id, false, false); }
        });
    }
    /** Si la persona ya escogió una voz en español se respeta, con su velocidad. Si no, la más cercana que haya. */
    private boolean enEspanol() {
        try {
            Voice v = tts.getDefaultVoice();
            if (v != null && "es".equals(new Locale(v.getLocale().getLanguage()).getLanguage()) || v != null && "spa".equals(v.getLocale().getLanguage())) return tts.setVoice(v) == TextToSpeech.SUCCESS;
        } catch (RuntimeException motorRaro) { }
        for (String[] i : IDIOMAS) {
            Locale l = new Locale(i[0], i[1]);
            if (tts.isLanguageAvailable(l) >= (i[1].isEmpty() ? TextToSpeech.LANG_AVAILABLE : TextToSpeech.LANG_COUNTRY_AVAILABLE)) return tts.setLanguage(l) >= TextToSpeech.LANG_AVAILABLE;
        }
        return false;
    }
    private void cargo(boolean bien) {
        estado = bien ? "lista" : "no";
        contar("estado", estado, false);
        List<Frase> v = new ArrayList<Frase>(esperan);
        esperan.clear();
        if (bien) for (Frase f : v) hablar(f, false);
    }
    private void sumar(List<Frase> v, boolean urgente) {
        if ("cargando".equals(estado)) { if (urgente) esperan.clear(); esperan.addAll(v); return; }
        if (!"lista".equals(estado)) return;
        for (int i = 0; i < v.size(); i++) hablar(v.get(i), urgente && i == 0);
    }
    @SuppressWarnings("deprecation")
    private void hablar(Frase f, boolean corta) {
        if (corta) { tts.stop(); suenan.clear(); }
        // La música baja mientras habla y vuelve al terminar.
        if (suenan.isEmpty()) audio.requestAudioFocus(foco, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
        String id = ++cuenta + "#" + f.id;
        suenan.add(id);
        if (f.silencio > 0) tts.playSilentUtterance(f.silencio, TextToSpeech.QUEUE_ADD, "");
        if (tts.speak(f.texto, TextToSpeech.QUEUE_ADD, null, id) != TextToSpeech.SUCCESS) { suenan.clear(); soltar(); estado = "no"; contar("estado", "no", false); } // el motor se cayó: se vuelve a crear la próxima vez
    }
    private void fin(final String id, final boolean cuenta, final boolean falla) {
        PRINCIPAL.post(new Runnable() { @Override public void run() {
            if (id == null || !suenan.remove(id)) return;
            if (suenan.isEmpty()) soltar();
            String suyo = id.substring(id.indexOf('#') + 1);
            if (cuenta && !suyo.isEmpty()) contar("termino", suyo, falla);
        } });
    }
    private void contar(String que, String v, boolean falla) {
        if (oyente == null) return;
        try { JSONObject o = new JSONObject().put("tipo", "voz").put(que, v); if (falla) o.put("falla", true); oyente.conto(o); } catch (JSONException e) { }
    }
    @SuppressWarnings("deprecation")
    private void soltar() { audio.abandonAudioFocus(foco); }
    private void parar() { esperan.clear(); suenan.clear(); tts.stop(); soltar(); }
    private void cerrar() { cerrada = true; parar(); tts.shutdown(); }
}
