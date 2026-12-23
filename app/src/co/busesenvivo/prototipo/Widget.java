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
import java.io.IOException;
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
        if (Vigia.rutas(c).length() == 0 && filas(c).length() == 0) { pintar(c); return; }
        final BroadcastReceiver.PendingResult r = goAsync();
        pintar(c, "Revisando…");
        new Thread() { @Override public void run() { try { vivos(c); if (Vigia.rutas(c).length() > 0) Vigia.revisar(c); else pintar(c); } finally { if (r != null) r.finish(); } } }.start();
    }

    /** Lo que muestra: los favoritos, del más usado al menos usado. d: {"festivos":[],"filas":[{"id","tipo":"viaje|lugar|bus|parada","n","l","c","t","ops":[...]}]} */
    static void guardar(Context c, String d) throws JSONException {
        JSONObject o = new JSONObject(d);
        o.getJSONArray("filas");
        if (o.toString().equals(Vigia.guardado(c).getString("widget", ""))) return;
        Vigia.guardado(c).edit().putString("widget", o.toString()).remove("vivos").apply();
        pintar(c);
    }
    private static JSONObject pedido(Context c) { try { return new JSONObject(Vigia.guardado(c).getString("widget", "{}")); } catch (JSONException e) { return new JSONObject(); } }
    /** Con una interfaz vieja solo están los buses que se siguen. */
    private static JSONArray filas(Context c) { JSONArray f = pedido(c).optJSONArray("filas"); return f != null ? f : Vigia.rutas(c); }

    /** Busca en vivo el bus de cada ruta guardada. Solo al tocar Actualizar, porque baja las posiciones de todos los buses. */
    private static void vivos(Context c) {
        JSONArray f = filas(c);
        boolean hay = false;
        for (int i = 0; i < f.length(); i++) hay = hay || f.optJSONObject(i).has("ops");
        if (!hay) return;
        JSONObject v = new JSONObject();
        try {
            Llegadas l = Llegadas.leer(Vigia.bajar("positions.pb"));
            v = enVivo(c, l, System.currentTimeMillis());
        } catch (IOException e) { } catch (JSONException e) { } // sin datos en vivo quedan las horas programadas
        Vigia.guardado(c).edit().putString("vivos", v.toString()).apply();
    }
    static JSONObject enVivo(Context c, Llegadas l, long ahora) throws JSONException {
        JSONObject v = new JSONObject();
        JSONArray f = filas(c);
        for (int i = 0; i < f.length(); i++) {
            JSONObject x = f.optJSONObject(i);
            Llegadas.Paso p = Llegadas.proximo(x.optJSONArray("ops"), pedido(c).optJSONArray("festivos"), l, ahora);
            if (p != null && p.vivo) v.put(x.optString("id"), new JSONObject().put("cuando", p.cuando).put("l", p.opcion.optString("l")).put("c", p.opcion.optString("c")).put("t", p.opcion.optString("t")));
        }
        return v;
    }

    static void pintar(Context c) { pintar(c, null); }
    private static void pintar(Context c, String pie) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : ids(c)) m.updateAppWidget(id, vista(c, m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110), pie));
    }

    static RemoteViews vista(Context c, int alto, String pie) {
        SharedPreferences g = Vigia.guardado(c);
        JSONArray filas = filas(c), festivos = pedido(c).optJSONArray("festivos");
        JSONObject estados, vivos;
        try { estados = new JSONObject(g.getString("estados", "{}")); vivos = new JSONObject(g.getString("vivos", "{}")); } catch (JSONException e) { estados = new JSONObject(); vivos = estados; }
        long revisado = g.getLong("revisado", 0), datos = g.getLong("datos", 0), ya = System.currentTimeMillis(), ahora = ya / 1000, cambia = 0;
        boolean viejo = ahora - Math.min(revisado, datos) > VIEJO, buses = false;
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        // Con la letra del celular más grande caben menos filas, pero ninguna se corta.
        float letras = Math.max(1, c.getResources().getConfiguration().fontScale);
        boolean grande = letras > 1.3f;
        int caben = Math.max(1, Math.min(FILAS.length, (int) ((alto - 40 * letras) / (34 * letras)))), hay = filas.length();
        for (int i = 0; i < FILAS.length; i++) {
            JSONObject r = i < caben ? filas.optJSONObject(i) : null;
            v.setViewVisibility(FILAS[i], r == null ? View.GONE : View.VISIBLE);
            if (r == null) continue;
            String tipo = r.optString("tipo", "bus"), id = r.optString("id"), e = "", placa = r.optString("l");
            String fondo = r.optString("c"), letra = r.optString("t");
            int tono = R.color.gris;
            if (tipo.equals("bus")) {
                buses = true;
                boolean novedad = !viejo && estados.has(r.optString("ruta", id));
                e = viejo ? "Sin datos" : estados.optString(r.optString("ruta", id), "Sin avisos");
                if (novedad) tono = R.color.novedad;
            } else if (r.has("ops")) {
                JSONObject b = vivos.optJSONObject(id);
                long cuando = b == null ? 0 : b.optLong("cuando");
                if (cuando > ya) { e = "En vivo " + Salidas.hora(cuando / 1000); tono = R.color.verde; placa = b.optString("l"); fondo = b.optString("c"); letra = b.optString("t"); }
                else {
                    Llegadas.Paso p = Llegadas.proximo(r.optJSONArray("ops"), festivos, null, ya);
                    cuando = p == null ? 0 : p.cuando;
                    if (p != null) { e = Salidas.hora(cuando / 1000); placa = p.opcion.optString("l"); fondo = p.opcion.optString("c"); letra = p.opcion.optString("t"); cuando -= p.opcion.optInt("pie") * 1000L; }
                }
                if (cuando > 0 && (cambia == 0 || cuando < cambia)) cambia = cuando;
            }
            boolean conPlaca = !placa.isEmpty();
            v.setTextViewText(PLACAS[i], conPlaca ? placa : "★");
            v.setInt(PLACAS[i], "setBackgroundColor", conPlaca ? color(fondo, "#5b6675") : Color.TRANSPARENT);
            v.setTextColor(PLACAS[i], conPlaca ? color(letra, "#ffffff") : c.getResources().getColor(R.color.azul));
            v.setTextViewText(NOMBRES[i], r.optString("n"));
            v.setTextViewText(ESTADOS[i], !grande ? e : e.startsWith("En vivo ") ? "En vivo\n" + e.substring(8) : e.matches("\\D.*") ? e.replaceFirst(" ", "\n") : e);
            v.setInt(NOMBRES[i], "setMaxLines", grande ? 2 : 1);
            v.setInt(ESTADOS[i], "setMaxLines", grande ? 2 : 1);
            v.setContentDescription(FILAS[i], (conPlaca ? placa + ", " : "") + r.optString("n") + (e.isEmpty() ? "" : ", " + e));
            v.setTextColor(ESTADOS[i], c.getResources().getColor(tono));
            v.setOnClickPendingIntent(FILAS[i], Vigia.abrir(c, r.has("tipo") ? "fav/" + id : "ruta/" + id));
        }
        if (cambia > 0) Avisador.repintar(c, cambia + 1000);
        v.setViewVisibility(R.id.vacio, hay == 0 ? View.VISIBLE : View.GONE);
        String t = !buses && pie == null ? "" : pie != null ? pie : hay == 0 ? "" : revisado == 0 ? "Aún sin revisar" : (g.getBoolean("falla", false) ? "Sin conexión. Revisado " : "Revisado ") + hora(revisado, ahora);
        v.setTextViewText(R.id.pie, hay > caben && pie == null ? (t.isEmpty() ? "" : t + " · ") + (hay - caben) + " más" : t);
        v.setOnClickPendingIntent(R.id.todo, Vigia.abrir(c, "favoritos"));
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
