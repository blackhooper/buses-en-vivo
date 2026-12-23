package co.busesenvivo.prototipo;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Revisa cada tanto los avisos de TransMilenio para las rutas favoritas: manda notificaciones y llena el widget.
 * Las rutas quedan solo en el celular; a TransMilenio se le pide el archivo completo de avisos, sin decirle cuáles son.
 */
public class Vigia extends JobService {
    private static final String CANAL = "avisos";
    private static final int TRABAJO = 1;
    private Thread hilo;

    static SharedPreferences guardado(Context c) { return c.getSharedPreferences("vigia", MODE_PRIVATE); }

    /** d: {"avisos":bool,"cada":minutos,"wifi":bool,"rutas":[{"id","ids":[],"l","c","t","n"}]}. ids: todos los códigos de esa ruta. */
    static void seguir(Context c, String d) throws JSONException {
        JSONObject nuevo = new JSONObject(d);
        nuevo.getJSONArray("rutas");
        SharedPreferences g = guardado(c);
        JSONObject antes = pedido(c);
        boolean empieza = nuevo.optBoolean("avisos") && !antes.optBoolean("avisos");
        SharedPreferences.Editor e = g.edit().putString("pedido", nuevo.toString());
        if (empieza) e.putBoolean("callar", true); // lo que ya estaba publicado no se notifica
        e.apply();
        if (!nuevo.toString().equals(antes.toString())) { programar(c, true); Widget.pintar(c); }
        else programar(c, false);
    }
    static JSONObject pedido(Context c) {
        try { return new JSONObject(guardado(c).getString("pedido", "{\"rutas\":[]}")); } catch (JSONException e) { return new JSONObject(); }
    }
    static JSONArray rutas(Context c) { JSONArray r = pedido(c).optJSONArray("rutas"); return r == null ? new JSONArray() : r; }

    static void programar(Context c, boolean cambio) {
        JobScheduler j = (JobScheduler) c.getSystemService(JOB_SCHEDULER_SERVICE);
        JSONObject p = pedido(c);
        boolean hace = rutas(c).length() > 0 && (p.optBoolean("avisos") || Widget.hay(c));
        if (!hace) { j.cancel(TRABAJO); return; }
        if (!cambio && j.getPendingJob(TRABAJO) != null) return;
        long cada = Math.max(15, p.optInt("cada", 30)) * 60000L;
        j.schedule(new JobInfo.Builder(TRABAJO, new ComponentName(c, Vigia.class)).setPeriodic(cada).setPersisted(true)
                .setRequiredNetworkType(p.optBoolean("wifi") ? JobInfo.NETWORK_TYPE_UNMETERED : JobInfo.NETWORK_TYPE_ANY).build());
    }

    @Override public boolean onStartJob(final JobParameters p) {
        hilo = new Thread() { @Override public void run() { revisar(Vigia.this); jobFinished(p, false); } };
        hilo.start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters p) { return false; }

    /** Baja los avisos y actualiza notificaciones y widget. Si falla, conserva lo último y anota la falla. */
    static synchronized boolean revisar(Context c) {
        boolean bien = false;
        try { aplicar(c, bajar("alerts.pb")); bien = true; }
        catch (IOException e) { guardado(c).edit().putBoolean("falla", true).apply(); }
        Widget.pintar(c);
        return bien;
    }

    static void aplicar(Context c, byte[] datos) throws IOException {
        Alertas a = Alertas.leer(datos);
        // Un archivo sin ningún aviso (pasa de madrugada) no borra lo ya visto: si no, al volver se notificaría todo otra vez.
        if (a.avisos.isEmpty()) { guardado(c).edit().putLong("revisado", System.currentTimeMillis() / 1000).putInt("bytes", datos.length).putBoolean("falla", false).apply(); return; }
        long ahora = System.currentTimeMillis() / 1000;
        SharedPreferences g = guardado(c);
        JSONArray rutas = rutas(c);
        JSONObject vistos = vistos(c);
        boolean avisar = pedido(c).optBoolean("avisos") && !g.getBoolean("callar", false) && g.contains("vistas");
        JSONObject estados = new JSONObject();
        try {
            for (Alertas.Aviso v : a.avisos) {
                Set<String> mias = new HashSet<String>();
                for (int i = 0; i < rutas.length(); i++) {
                    JSONObject r = rutas.optJSONObject(i);
                    if (r == null || !toca(r, v.rutas)) continue;
                    mias.add(r.optString("l"));
                    if (v.vigente(ahora)) estados.put(r.optString("id"), estados.has(r.optString("id")) ? "Varios avisos" : v.tipo());
                }
                // La misma novedad puede venir repetida, una vez por ruta o por código: cada ruta se avisa una sola vez.
                for (String l : mias) {
                    String k = v.clave() + "|" + l;
                    if (!v.vigente(ahora)) continue;
                    if (avisar && !vistos.has(k)) notificar(c, k, l, v);
                    vistos.put(k, ahora);
                }
            }
        } catch (JSONException e) { throw new IOException(e); }
        g.edit().putString("vistas", vistos.toString()).remove("vistos").putString("estados", estados.toString()).putLong("revisado", ahora).putLong("datos", a.hora)
                .putInt("bytes", datos.length).putBoolean("falla", false).putBoolean("callar", false).apply();
    }
    private static boolean toca(JSONObject ruta, List<String> avisadas) {
        JSONArray ids = ruta.optJSONArray("ids");
        if (ids == null) return avisadas.contains(ruta.optString("id"));
        for (int i = 0; i < ids.length(); i++) if (avisadas.contains(ids.optString(i))) return true;
        return false;
    }
    /** Avisos ya vistos: "clave|letrero" y cuándo se vio por última vez. Se olvidan dos días después de desaparecer, por si TransMilenio los quita un rato y los vuelve a poner. */
    static JSONObject vistos(Context c) {
        long tope = System.currentTimeMillis() / 1000 - 2 * 86400;
        JSONObject r = new JSONObject();
        try {
            JSONObject v = new JSONObject(guardado(c).getString("vistas", "{}"));
            for (Iterator<String> i = v.keys(); i.hasNext();) { String k = i.next(); if (v.getLong(k) > tope) r.put(k, v.getLong(k)); }
        } catch (JSONException e) { }
        return r;
    }

    static byte[] bajar(String archivo) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(Principal.VIVO + archivo).openConnection();
        try {
            c.setConnectTimeout(15000);
            c.setReadTimeout(20000);
            c.setUseCaches(false);
            c.setRequestProperty("User-Agent", Principal.AGENTE);
            if (c.getResponseCode() != 200) throw new IOException("respuesta " + c.getResponseCode());
            InputStream i = c.getInputStream();
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            for (int n; (n = i.read(b)) > 0;) { o.write(b, 0, n); if (o.size() > 8 * 1024 * 1024) throw new IOException("archivo muy grande"); }
            return o.toByteArray();
        } finally { c.disconnect(); }
    }

    static PendingIntent abrir(Context c, String que) {
        Intent i = new Intent(c, Principal.class).setAction(Intent.ACTION_VIEW).setData(Uri.parse("busesenvivo:" + que)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void notificar(Context c, String clave, String letrero, Alertas.Aviso v) {
        String texto = v.detalle.isEmpty() || v.detalle.equals(v.titulo) ? v.titulo : v.titulo + "\n" + v.detalle;
        notificar(c, CANAL, "Desvíos y cierres de tus rutas", clave, letrero + ": " + v.tipo(), v.titulo, texto, "avisos");
    }
    /** clave: la que se repite cambia la notificación anterior en vez de sumar otra. que: lo que abre al tocarla. */
    @SuppressWarnings("deprecation")
    static void notificar(Context c, String idCanal, String nombreCanal, String clave, String titulo, String corto, String texto, String que) {
        NotificationManager m = (NotificationManager) c.getSystemService(NOTIFICATION_SERVICE);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel canal = new NotificationChannel(idCanal, nombreCanal, NotificationManager.IMPORTANCE_DEFAULT);
            m.createNotificationChannel(canal);
            b = new Notification.Builder(c, idCanal);
        } else b = new Notification.Builder(c).setDefaults(Notification.DEFAULT_ALL);
        m.notify(clave, 1, b.setSmallIcon(R.drawable.aviso).setColor(Color.parseColor("#0b57b7")).setContentTitle(titulo).setContentText(corto)
                .setStyle(new Notification.BigTextStyle().bigText(texto)).setContentIntent(abrir(c, que)).setAutoCancel(true).build());
    }
}
