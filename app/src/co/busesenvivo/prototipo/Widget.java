package co.busesenvivo.prototipo;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Widget: tus rutas favoritas y si tienen avisos de TransMilenio. */
public class Widget extends AppWidgetProvider {
    private static final String REFRESCAR = "co.busesenvivo.prototipo.REFRESCAR";
    private static final long VIEJO = 3 * 3600;
    private static final int[] FILAS = { R.id.fila1, R.id.fila2, R.id.fila3, R.id.fila4, R.id.fila5, R.id.fila6 },
            PLACAS = { R.id.placa1, R.id.placa2, R.id.placa3, R.id.placa4, R.id.placa5, R.id.placa6 },
            NOMBRES = { R.id.nombre1, R.id.nombre2, R.id.nombre3, R.id.nombre4, R.id.nombre5, R.id.nombre6 },
            ESTADOS = { R.id.estado1, R.id.estado2, R.id.estado3, R.id.estado4, R.id.estado5, R.id.estado6 };

    static int[] ids(Context c) { return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, Widget.class)); }
    static boolean hay(Context c) { return ids(c).length > 0; }

    @Override public void onEnabled(Context c) { Vigia.programar(c, true); }
    @Override public void onDisabled(Context c) { Vigia.programar(c, true); }
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { pintar(c); if (vencido(c)) refrescar(c); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { pintar(c); }
    @Override public void onReceive(Context c, Intent i) { if (REFRESCAR.equals(i.getAction())) refrescar(c); else super.onReceive(c, i); }

    private static boolean vencido(Context c) { return System.currentTimeMillis() / 1000 - Vigia.guardado(c).getLong("revisado", 0) > 1800; }

    private void refrescar(final Context c) {
        if (Vigia.rutas(c).length() == 0) { pintar(c); return; }
        final BroadcastReceiver.PendingResult r = goAsync();
        pintar(c, "Revisando…");
        new Thread() { @Override public void run() { try { Vigia.revisar(c); } finally { if (r != null) r.finish(); } } }.start();
    }

    static void pintar(Context c) { pintar(c, null); }
    private static void pintar(Context c, String pie) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : ids(c)) m.updateAppWidget(id, vista(c, m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110), pie));
    }

    static RemoteViews vista(Context c, int alto, String pie) {
        SharedPreferences g = Vigia.guardado(c);
        JSONArray rutas = Vigia.rutas(c);
        JSONObject estados;
        try { estados = new JSONObject(g.getString("estados", "{}")); } catch (JSONException e) { estados = new JSONObject(); }
        long revisado = g.getLong("revisado", 0), datos = g.getLong("datos", 0), ahora = System.currentTimeMillis() / 1000;
        boolean viejo = ahora - Math.min(revisado, datos) > VIEJO;
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        int caben = Math.max(1, Math.min(FILAS.length, (alto - 40) / 34)), hay = rutas.length();
        for (int i = 0; i < FILAS.length; i++) {
            JSONObject r = i < caben ? rutas.optJSONObject(i) : null;
            v.setViewVisibility(FILAS[i], r == null ? View.GONE : View.VISIBLE);
            if (r == null) continue;
            v.setTextViewText(PLACAS[i], r.optString("l"));
            v.setInt(PLACAS[i], "setBackgroundColor", color(r.optString("c"), "#5b6675"));
            v.setTextColor(PLACAS[i], color(r.optString("t"), "#ffffff"));
            v.setTextViewText(NOMBRES[i], r.optString("n"));
            String e = viejo ? "Sin datos" : estados.optString(r.optString("id"), "Sin avisos");
            boolean novedad = !viejo && estados.has(r.optString("id"));
            v.setTextViewText(ESTADOS[i], e);
            v.setTextColor(ESTADOS[i], c.getResources().getColor(novedad ? R.color.novedad : R.color.gris));
            v.setOnClickPendingIntent(FILAS[i], Vigia.abrir(c, "ruta/" + r.optString("id")));
        }
        v.setViewVisibility(R.id.vacio, hay == 0 ? View.VISIBLE : View.GONE);
        String t = pie != null ? pie : hay == 0 ? "" : revisado == 0 ? "Aún sin revisar" : (g.getBoolean("falla", false) ? "Sin conexión. Revisado " : "Revisado ") + hora(revisado, ahora);
        v.setTextViewText(R.id.pie, hay > caben && pie == null ? t + " · " + (hay - caben) + " más" : t);
        v.setOnClickPendingIntent(R.id.todo, Vigia.abrir(c, "avisos"));
        v.setOnClickPendingIntent(R.id.refrescar, PendingIntent.getBroadcast(c, 0, new Intent(c, Widget.class).setAction(REFRESCAR), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }
    private static int color(String s, String otro) { try { return Color.parseColor(s); } catch (RuntimeException e) { return Color.parseColor(otro); } }
    static String hora(long s, long ahora) {
        SimpleDateFormat f = new SimpleDateFormat(ahora - s > 18 * 3600 ? "d MMM, h:mm a" : "h:mm a", new Locale("es", "CO"));
        f.setTimeZone(TimeZone.getTimeZone("America/Bogota"));
        return f.format(new Date(s * 1000));
    }
}
