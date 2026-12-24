package co.busesenvivo.prototipo;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Acompaña un viaje con la pantalla apagada o con otra app abierta y avisa antes de cada bajada.
 * La ubicación se usa aquí mismo: no se envía, y solo se guarda si la persona pidió el tiquete de ese viaje (ver Recorrido). Se apaga solo al llegar.
 */
public class Viajero extends Service {
    private static final String FIJO = "viaje", AVISO = "llegada", TERMINAR = "terminar", REPETIR = "repetir";
    private static final int ID_FIJO = 20, ID_AVISO = 21, ID_TIQUETE = 22;
    private static final long LATIDO = 5000, DE_MAS = 60 * 60000L; // se apaga una hora después de lo previsto aunque no sepa que llegó
    private static final AudioAttributes ALARMA = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
    private static volatile Viajero activo;

    private final Handler reloj = new Handler(Looper.getMainLooper());
    private Seguidor viaje;
    private String pedido = "", mostrado = "";
    private String voz = "no"; // siempre, audifonos o no
    private int veces = 1;
    private JSONObject golpes;
    private boolean guiado;
    private long cada, tope;
    private boolean midiendo;            // la persona pidió el tiquete de este viaje
    private double[] destino;            // hasta dónde se mide la última caminata: latitud y longitud
    private long espera, anotado, bajado; // cuánto se mide después de la última bajada, última posición guardada y cuándo terminó
    private String ultimo = "";          // clase del último aviso, por si la página no estaba a la vista
    private static final long PASO = 15000;
    private JSONArray tramos, datos = new JSONArray(); // de cada bus, cómo reconocerlo en vivo; y curiosidades para el camino
    private volatile long pasa, bajando;  // cuándo llega el bus que se espera, según su posición en vivo, y última vez que se buscó
    private volatile int pasaDe = -1;
    private int primerDato;
    private static final long CADA_BUS = 45000, CADA_DATO = 4 * 60000L;
    private PowerManager.WakeLock despierto;
    private LocationManager gps;

    /** Hora del celular al abrir la app más lo que ha pasado: si alguien cambia la hora en pleno viaje, no se pierde la cuenta. */
    private static final long INICIO = System.currentTimeMillis() - SystemClock.elapsedRealtime();
    private static long ahora() { return INICIO + SystemClock.elapsedRealtime(); }

    static boolean hay() { return activo != null; }
    /** Si ya hay un viaje, este lo reemplaza. Con "sigue": true son los mismos buses con otras frases, y no se pierde por dónde va. */
    static boolean empezar(Context c, String viaje) {
        boolean sigue = false;
        Viajero v = activo;
        if (v != null) try {
            JSONObject o = new JSONObject(viaje);
            synchronized (v) {
                sigue = o.optBoolean("sigue") && v.viaje != null && new Seguidor(o, 0).buses() == v.viaje.buses();
                if (sigue) guardado(c).edit().putString("viaje", viaje).putString("estado", v.viaje.estado().toString()).apply();
            }
        } catch (JSONException e) { sigue = false; }
        if (!sigue) guardado(c).edit().putString("viaje", viaje).remove("estado").apply();
        Intent i = new Intent(c, Viajero.class).putExtra("nuevo", true).putExtra("sigue", sigue);
        try { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i); return true; }
        catch (RuntimeException noDeja) { return false; }
    }
    private static SharedPreferences guardado(Context c) { return c.getSharedPreferences("viajero", MODE_PRIVATE); }
    /** Lo que muestra la interfaz: {clave, titulo, texto}, o null si no hay viaje. */
    static Object estado() throws JSONException {
        Viajero v = activo;
        if (v == null) return JSONObject.NULL;
        long ahora = ahora();
        synchronized (v) { return v.viaje == null ? JSONObject.NULL : new JSONObject().put("clave", new JSONObject(v.pedido).optString("clave")).put("titulo", v.viaje.titulo(ahora)).put("texto", v.viaje.texto(ahora)).put("aviso", v.ultimo).put("midiendo", v.midiendo); }
    }

    private final LocationListener oyente = new LocationListener() {
        @Override public void onLocationChanged(Location l) { llego(l); }
        @Override public void onStatusChanged(String p, int e, Bundle b) { }
        @Override public void onProviderEnabled(String p) { }
        @Override public void onProviderDisabled(String p) { }
    };
    private final Runnable latido = new Runnable() { @Override public void run() {
        long ahora = ahora();
        synchronized (Viajero.this) { if (viaje == null) return; avisar(viaje.tic(ahora)); }
        reloj.postDelayed(this, LATIDO);
        pintar();
    } };

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent i, int banderas, int id) {
        if (i != null && TERMINAR.equals(i.getAction())) { stopSelf(); return START_NOT_STICKY; }
        if (i != null && REPETIR.equals(i.getAction())) {
            synchronized (this) { if (viaje == null) stopSelf(); else Voz.avisar(this, viaje.titulo(ahora()) + ". " + viaje.texto(ahora()), 1, 0); }
            return START_STICKY;
        }
        long ahora = ahora();
        SharedPreferences g = guardado(this);
        try {
            synchronized (this) {
                pedido = g.getString("viaje", "");
                JSONObject o = new JSONObject(pedido);
                viaje = new Seguidor(o, ahora);
                guiar(o.optJSONObject("guia"));
                tramos = o.optJSONArray("tramos"); pasa = bajando = 0; pasaDe = -1;
                datos = o.optJSONArray("datos"); if (datos == null || guiado) datos = new JSONArray();
                primerDato = datos.length() == 0 ? 0 : (int) (ahora / CADA_DATO % datos.length());
                if (g.contains("estado")) viaje.retomar(new JSONObject(g.getString("estado", "")));
                medir(o, g.contains("estado") || i == null || i.getBooleanExtra("sigue", false));
            }
            tope = Math.max(ahora, viaje.llegada()) + DE_MAS;
            activo = this;
            Notification n = fija();
            if (Build.VERSION.SDK_INT >= 29) startForeground(ID_FIJO, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION); else startForeground(ID_FIJO, n);
        } catch (JSONException | RuntimeException noSePudo) { stopSelf(); return START_NOT_STICKY; }
        if (i == null || !i.getBooleanExtra("sigue", false)) ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancel(ID_AVISO);
        if (despierto == null) { despierto = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "busesenvivo:viaje"); despierto.setReferenceCounted(false); }
        despierto.acquire(Math.max(1, tope - ahora));
        cada = 0; escuchar(ahora);
        reloj.removeCallbacks(latido); reloj.postDelayed(latido, LATIDO);
        return START_STICKY; // si Android la cierra por memoria, vuelve y sigue donde iba
    }

    /** m: {"destino":[lat,lon],"espera":segundos}, solo si la persona pidió el tiquete de este viaje. */
    private void medir(JSONObject o, boolean sigue) {
        JSONObject m = o.optJSONObject("medir");
        if (!sigue) { bajado = 0; ultimo = ""; if (midiendo && m == null) Recorrido.terminar(this); }
        midiendo = m != null && Recorrido.empezar(this, o.optString("clave"), sigue || m.optBoolean("sigue"));
        if (!midiendo) return;
        JSONArray d = m.optJSONArray("destino");
        destino = d == null || d.length() < 2 ? null : new double[] { d.optDouble(0), d.optDouble(1) };
        espera = Math.max(60, Math.min(2400, m.optLong("espera", 600))) * 1000;
    }
    /** Después de la última bajada sigue midiendo la caminata, hasta llegar o hasta que pase el tiempo. */
    private boolean falta(long ahora, Location l) {
        if (!midiendo || destino == null) return false;
        if (bajado == 0) bajado = ahora;
        if (ahora - bajado > espera) return false;
        return l == null || Math.hypot((l.getLatitude() - destino[0]) * 110574, (l.getLongitude() - destino[1]) * 110950) > 60;
    }
    private Location aqui;

    /** Cómo quiere la persona que le avise. Si la interfaz no lo dice, no habla y vibra como siempre. */
    private void guiar(JSONObject g) {
        guiado = g != null;
        String v = g == null ? "no" : g.optString("voz", "no");
        voz = v.equals("siempre") || v.equals("audifonos") ? v : "no";
        veces = g == null ? 1 : Math.max(1, Math.min(3, g.optInt("veces", 1)));
        golpes = g == null ? null : g.optJSONObject("golpes");
        if (!voz.equals("no")) Voz.preparar(this);
    }
    private long[] vibracion(String clase, long... siFalta) {
        JSONArray a = golpes == null ? null : golpes.optJSONArray(clase);
        if (a == null || a.length() < 2 || a.length() > 12) return siFalta;
        long[] r = new long[a.length()]; long suma = 0;
        for (int i = 0; i < r.length; i++) { r[i] = a.optLong(i, -1); if (r[i] < 0 || r[i] > 1500) return siFalta; if (i % 2 == 1) suma += r[i]; }
        return suma > 0 ? r : siFalta;
    }
    /** Habla una sola voz: la página si está a la vista, TalkBack si lee la pantalla, o esta. */
    private void hablar(Seguidor.Aviso a, String clase) {
        if (!guiado) return;
        if (Principal.visible) { try { Principal.aviso(new JSONObject().put("tipo", "aviso").put("clase", clase).put("titulo", a.titulo).put("texto", a.texto).put("voz", a.voz)); } catch (JSONException e) { } return; }
        if (voz.equals("no") || voz.equals("audifonos") && !Voz.hayAudifonos(this)) return;
        if (Principal.lector(this) && ((PowerManager) getSystemService(POWER_SERVICE)).isInteractive()) return;
        Voz.avisar(this, a.voz, veces, 900);
    }

    /** Pide la posición más seguido solo cuando falta poco. */
    private void escuchar(long ahora) {
        long quiere = midiendo ? Math.min(PASO, viaje.cada(ahora)) : viaje.cada(ahora);
        if (quiere == cada) return;
        cada = quiere;
        if (gps == null) gps = (LocationManager) getSystemService(LOCATION_SERVICE);
        try {
            gps.removeUpdates(oyente);
            for (String p : new String[] { LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER })
                if (gps.getAllProviders().contains(p)) gps.requestLocationUpdates(p, cada, 0, oyente, Looper.getMainLooper());
        } catch (SecurityException sinPermiso) { } // sigue con el horario
    }

    void llego(Location l) {
        long ahora = ahora();
        synchronized (this) {
            if (viaje == null || SystemClock.elapsedRealtimeNanos() - l.getElapsedRealtimeNanos() > 20e9) return;
            float error = l.hasAccuracy() ? l.getAccuracy() : 100;
            if (midiendo && error <= 120) {
                aqui = l;
                if (ahora - anotado >= 8000) { anotado = ahora; Recorrido.anotar(this, ahora, l.getLatitude(), l.getLongitude(), error); }
            }
            avisar(viaje.ubicar(l.getLatitude(), l.getLongitude(), l.hasAccuracy() ? l.getAccuracy() : 100, ahora));
        }
        pintar();
    }

    private void pintar() {
        long ahora = ahora();
        if (viaje == null) return;
        if (ahora > tope || viaje.terminado() && !falta(ahora, aqui)) { stopSelf(); return; }
        escuchar(ahora);
        buscarBus(ahora);
        String t = viaje.titulo(ahora) + "\n" + texto(ahora) + "\n" + viaje.avance(ahora) + hora(ahora) + dato(ahora);
        if (t.equals(mostrado)) return;
        mostrado = t;
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(ID_FIJO, fija());
        try { guardado(this).edit().putString("estado", viaje.estado().toString()).apply(); } catch (JSONException e) { }
    }

    /** Mientras se espera un bus, dónde viene: la misma cuenta del widget. No baja nada si la app está a la vista, porque ahí ya se ve. */
    private void buscarBus(long ahora) {
        final int k = viaje.espera();
        if (k < 0 || k != pasaDe && pasaDe >= 0) { pasa = 0; pasaDe = -1; }
        final JSONObject o = k < 0 || tramos == null ? null : tramos.optJSONObject(k), v = o == null ? null : o.optJSONObject("vivo");
        if (v == null || Principal.visible || ahora - bajando < CADA_BUS || ahora < o.optLong("sale") - 45 * 60000L) return;
        bajando = ahora;
        new Thread(new Runnable() { @Override public void run() {
            long x = 0;
            try { long ya = ahora(); x = Llegadas.enVivo(v, Llegadas.leer(Vigia.bajar("positions.pb")), ya, ya); } catch (java.io.IOException e) { } catch (RuntimeException e) { } // sin datos queda como estaba
            pasa = x; pasaDe = k;
        } }).start();
    }
    private String texto(long ahora) {
        if (viaje.espera() < 0 || viaje.espera() != pasaDe || pasa == 0 || ahora - bajando > 4 * CADA_BUS) return viaje.texto(ahora);
        double m = Math.max(0, pasa - ahora) / 60000.0; int a = (int) Math.floor(m * .8), b = Math.max(1, (int) Math.ceil(m * 1.3 + .5));
        return viaje.bus() + (b <= 2 ? " está llegando" : " llega en " + a + " a " + b + " min") + " · en vivo";
    }
    /** A qué hora llegaría, de 5 en 5 minutos porque es un cálculo; "" si no hay cómo saberlo. */
    private String hora(long ahora) {
        long l = viaje.llegaria(ahora, viaje.espera() >= 0 && viaje.espera() == pasaDe ? pasa : 0); if (l <= 0) return "";
        String h = Salidas.hora((l + 150000) / 300000 * 300);
        return "Llegas hacia " + (h.startsWith("1:") ? "la " : "las ") + h;
    }
    private String dato(long ahora) { return datos.length() == 0 || !viaje.tranquilo(ahora) ? "" : datos.optString((int) ((primerDato + ahora / CADA_DATO) % datos.length())); }

    private void canales() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager m = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        m.createNotificationChannel(new NotificationChannel(FIJO, "Viaje en curso", NotificationManager.IMPORTANCE_LOW));
        NotificationChannel a = new NotificationChannel(AVISO, "Llegada a tu parada", NotificationManager.IMPORTANCE_HIGH);
        a.enableVibration(false); // vibra la app, más fuerte y también en silencio
        a.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        m.createNotificationChannel(a);
    }
    @SuppressWarnings("deprecation")
    private Notification.Builder base(String canal) {
        canales();
        return (Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, canal) : new Notification.Builder(this)).setSmallIcon(R.drawable.aviso).setColor(Color.parseColor("#0b57b7"))
                .setContentIntent(Vigia.abrir(this, "viaje")).setVisibility(Notification.VISIBILITY_PUBLIC);
    }
    private Notification fija() {
        long ahora = ahora();
        PendingIntent fin = PendingIntent.getService(this, 1, new Intent(this, Viajero.class).setAction(TERMINAR), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = base(FIJO).setContentTitle(viaje.titulo(ahora)).setContentText(texto(ahora)).setSubText(hora(ahora)).setProgress(100, viaje.avance(ahora), false).setOngoing(true).setOnlyAlertOnce(true).setCategory(Notification.CATEGORY_NAVIGATION)
                .addAction(new Notification.Action.Builder(null, "Terminar", fin).build());
        String d = dato(ahora), l = viaje.luego();
        b.setStyle(new Notification.BigTextStyle().bigText(texto(ahora) + (l.isEmpty() ? "" : "\n" + l) + (d.isEmpty() ? "" : "\n\n¿Sabías que…? " + d)));
        if (!voz.equals("no")) b.addAction(new Notification.Action.Builder(null, "Repetir", PendingIntent.getService(this, 2, new Intent(this, Viajero.class).setAction(REPETIR), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build());
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    @SuppressWarnings("deprecation")
    private void avisar(List<Seguidor.Aviso> v) {
        NotificationManager m = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        for (Seguidor.Aviso a : v) {
            if (a.tipo == Seguidor.FIN) { m.cancel(ID_AVISO); continue; }
            Notification.Builder b = base(AVISO).setContentTitle(a.titulo).setContentText(a.texto).setStyle(new Notification.BigTextStyle().bigText(a.texto)).setAutoCancel(true).setCategory(Notification.CATEGORY_ALARM);
            if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_MAX).setDefaults(Notification.DEFAULT_SOUND);
            m.cancel(ID_AVISO); m.notify(ID_AVISO, b.build()); // se quita el anterior para que vuelva a sonar y a aparecer
            String clase = a.tipo == Seguidor.ALISTATE ? "alistate" : a.tipo == Seguidor.BAJATE ? "bajate" : "pasaste";
            ultimo = clase;
            hablar(a, clase);
            long[] golpes = a.tipo == Seguidor.ALISTATE ? vibracion(clase, 0, 500, 250, 500) : vibracion(clase, 0, 900, 250, 900, 250, 900);
            Vibrator w = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (w == null || !w.hasVibrator()) continue;
            if (Build.VERSION.SDK_INT >= 26) w.vibrate(VibrationEffect.createWaveform(golpes, -1), ALARMA); else w.vibrate(golpes, -1, ALARMA);
        }
    }

    private void tiquete() {
        NotificationManager m = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        m.notify(ID_TIQUETE, base(FIJO).setContentTitle("Tu tiquete de viaje está listo").setContentText("Toca para ver cuánto tardaste en cada parte.").setContentIntent(Vigia.abrir(this, "tiquete")).setAutoCancel(true).build());
        try { Principal.aviso(new JSONObject().put("tipo", "tiquete")); } catch (JSONException e) { }
    }

    @Override public void onDestroy() {
        if (activo == this) activo = null;
        reloj.removeCallbacks(latido);
        if (gps != null) gps.removeUpdates(oyente);
        if (despierto != null && despierto.isHeld()) despierto.release();
        guardado(this).edit().clear().apply();
        synchronized (this) { viaje = null; if (midiendo && Recorrido.terminar(this)) tiquete(); midiendo = false; }
        Voz.apagar();
        super.onDestroy();
    }
}
