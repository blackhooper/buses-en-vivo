package co.busesenvivo.prototipo;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

/** Lo que pasa a una hora: revisar antes de salir, recordar que se vence el transbordo y poner al día las horas del widget. Se vuelve a programar al prender el celular. */
public class Avisador extends BroadcastReceiver {
    private static final String SALIR = "co.busesenvivo.prototipo.SALIR", TRANSBORDO = "co.busesenvivo.prototipo.TRANSBORDO", WIDGET = "co.busesenvivo.prototipo.WIDGET";
    static final long FALTANDO = 20 * 60000L;

    @Override public void onReceive(final Context c, Intent i) {
        String a = String.valueOf(i.getAction());
        if (TRANSBORDO.equals(a)) { transbordo(c); return; }
        if (WIDGET.equals(a)) { Widget.pintar(c); return; }
        if (!SALIR.equals(a)) { programar(c); recordar(c, prefs(c).getLong("vence", 0)); Widget.pintar(c); return; } // se prendió el celular, cambió la hora o se actualizó la app
        final PendingResult r = goAsync();
        new Thread() { @Override public void run() { try { Salidas.revisar(c); } finally { programar(c); if (r != null) r.finish(); } } }.start();
    }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("recordatorio", Context.MODE_PRIVATE); }
    private static PendingIntent para(Context c, String accion) { return PendingIntent.getBroadcast(c, 0, new Intent(c, Avisador.class).setAction(accion), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE); }
    /** cuando 0: la quita. Sin permiso de alarmas exactas: Android la puede correr unos minutos. */
    private static void alarma(Context c, String accion, long cuando, boolean despierta) {
        AlarmManager m = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent p = para(c, accion);
        if (cuando == 0) m.cancel(p);
        else if (despierta) m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cuando, p);
        else m.set(AlarmManager.RTC, cuando, p);
    }
    static void programar(Context c) { alarma(c, SALIR, Salidas.proxima(c, System.currentTimeMillis()), true); }
    /** Repinta el widget cuando pase la hora que muestra, solo si la pantalla ya está prendida. */
    static void repintar(Context c, long cuando) { alarma(c, WIDGET, cuando, false); }

    /** vence: hasta cuándo sirve el transbordo, en milisegundos. 0 quita el recordatorio. */
    static boolean recordar(Context c, long vence) {
        long ahora = System.currentTimeMillis();
        boolean sirve = vence > ahora + 60000L && vence < ahora + 6 * 3600000L;
        if (sirve) prefs(c).edit().putLong("vence", vence).apply(); else prefs(c).edit().remove("vence").apply();
        alarma(c, TRANSBORDO, sirve ? Math.max(vence - FALTANDO, ahora + 1000) : 0, true);
        return sirve;
    }
    static long recordando(Context c) { long v = prefs(c).getLong("vence", 0); return v > System.currentTimeMillis() ? v : 0; }
    private static void transbordo(Context c) {
        long v = recordando(c);
        prefs(c).edit().remove("vence").apply();
        if (v == 0) return; // sonó tarde: ya no sirve decirlo
        String t = "Sirve hasta las " + Salidas.hora(v / 1000);
        Vigia.notificar(c, "transbordo", "Transbordo por vencerse", "transbordo", "Se te va a vencer el transbordo", t, t, "tarjeta");
    }
}
