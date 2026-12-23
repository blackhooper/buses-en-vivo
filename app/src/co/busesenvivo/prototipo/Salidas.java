package co.busesenvivo.prototipo;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * "Avisarme antes de salir": poco antes de la hora de un viaje guardado mira si TransMilenio publicó un cierre o un desvío que lo toque.
 * Apagado hasta que la persona lo activa. Los viajes y las horas no salen del celular: se baja el archivo completo de avisos y se compara aquí.
 */
final class Salidas {
    static final int ANTES = 60, CERCA = 15, SIGUE = 90; // minutos: primera revisión, segunda, y hasta cuándo mirar si ya se arregló
    private static final long NUEVO = 86400, VIEJO = 3 * 3600;
    private static final TimeZone BOGOTA = TimeZone.getTimeZone("America/Bogota");
    private Salidas() { }

    /** d: {"festivos":[20261225],"salidas":[{"id","n","dias":[0..6],"h":minutos,"planes":[{"l","m":minutos,"r":[códigos],"p":[paradas por las que pasa],"e":{parada donde se sube o se baja: nombre}}]}]}. El primer plan es el de siempre. */
    static void guardar(Context c, String d) throws JSONException {
        JSONObject o = new JSONObject(d);
        JSONArray v = o.getJSONArray("salidas");
        for (int i = 0; i < v.length(); i++) { JSONObject s = v.getJSONObject(i); s.getString("id"); s.getInt("h"); s.getJSONArray("dias"); s.getJSONArray("planes").getJSONObject(0); }
        prefs(c).edit().putString("pedido", o.toString()).apply();
        Avisador.programar(c);
    }
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("salidas", Context.MODE_PRIVATE); }
    private static JSONObject leer(Context c, String k) { try { return new JSONObject(prefs(c).getString(k, "{}")); } catch (JSONException e) { return new JSONObject(); } }
    private static List<JSONObject> lista(Context c) {
        List<JSONObject> r = new ArrayList<JSONObject>();
        JSONArray v = leer(c, "pedido").optJSONArray("salidas");
        for (int i = 0; v != null && i < v.length(); i++) if (v.optJSONObject(i) != null) r.add(v.optJSONObject(i));
        return r;
    }

    /** Medianoche de Bogotá, dias después de hoy, en milisegundos. */
    static long medianoche(long ahora, int dias) {
        Calendar k = Calendar.getInstance(BOGOTA);
        k.setTimeInMillis(ahora);
        k.set(Calendar.HOUR_OF_DAY, 0); k.set(Calendar.MINUTE, 0); k.set(Calendar.SECOND, 0); k.set(Calendar.MILLISECOND, 0);
        k.add(Calendar.DAY_OF_MONTH, dias);
        return k.getTimeInMillis();
    }
    static boolean festivo(JSONArray festivos, long dia) {
        Calendar k = Calendar.getInstance(BOGOTA);
        k.setTimeInMillis(dia);
        int f = k.get(Calendar.YEAR) * 10000 + (k.get(Calendar.MONTH) + 1) * 100 + k.get(Calendar.DAY_OF_MONTH);
        for (int i = 0; festivos != null && i < festivos.length(); i++) if (festivos.optInt(i) == f) return true;
        return false;
    }
    /** 0 domingo a 6 sábado. Un festivo cuenta como domingo. */
    static int diaDe(JSONArray festivos, long dia) {
        if (festivo(festivos, dia)) return 0;
        Calendar k = Calendar.getInstance(BOGOTA);
        k.setTimeInMillis(dia);
        return k.get(Calendar.DAY_OF_WEEK) - 1;
    }
    private static boolean toca(JSONObject s, JSONArray festivos, long dia) {
        JSONArray d = s.optJSONArray("dias");
        int hoy = diaDe(festivos, dia);
        for (int i = 0; d != null && i < d.length(); i++) if (d.optInt(i, -1) == hoy) return true;
        return false;
    }

    /** Cuándo hay que volver a revisar, en milisegundos. 0 si no hay nada activado. */
    static long proxima(Context c, long ahora) {
        long mejor = 0;
        JSONArray festivos = leer(c, "pedido").optJSONArray("festivos");
        JSONObject avisados = leer(c, "avisados");
        for (JSONObject s : lista(c)) for (int n = -1; n < 9; n++) {
            long dia = medianoche(ahora, n), sale = dia + s.optInt("h") * 60000L;
            if (!toca(s, festivos, dia)) continue;
            List<Long> v = new ArrayList<Long>();
            v.add(sale - ANTES * 60000L); v.add(sale - CERCA * 60000L);
            JSONObject a = avisados.optJSONObject(s.optString("id"));
            if (a != null && a.optLong("sale") == sale) for (long t = sale - ANTES * 60000L; t <= sale + SIGUE * 60000L; t += CERCA * 60000L) v.add(t);
            for (long t : v) if (t > ahora + 1000 && (mejor == 0 || t < mejor)) mejor = t;
        }
        long otra = prefs(c).getLong("reintento", 0);
        return otra > ahora && (mejor == 0 || otra < mejor) ? otra : mejor;
    }

    /** Los viajes que están entre la primera revisión y la hora de salida, o que tuvieron un problema y se sigue mirando si se arregló. */
    private static List<JSONObject> enCurso(Context c, long ahora, JSONObject avisados) throws JSONException {
        List<JSONObject> r = new ArrayList<JSONObject>();
        JSONArray festivos = leer(c, "pedido").optJSONArray("festivos");
        for (JSONObject s : lista(c)) for (int n = -1; n < 2; n++) {
            long dia = medianoche(ahora, n), sale = dia + s.optInt("h") * 60000L;
            JSONObject a = avisados.optJSONObject(s.optString("id"));
            boolean pendiente = a != null && a.optLong("sale") == sale;
            if (toca(s, festivos, dia) && ahora >= sale - (ANTES + 5) * 60000L && ahora <= sale + (pendiente ? SIGUE + 5 : 0) * 60000L) r.add(new JSONObject(s.toString()).put("sale", sale));
        }
        return r;
    }

    /** Lo que se hace cuando suena la alarma. Si algo falla no avisa ni dice que todo va bien: reintenta en cinco minutos. */
    static void revisar(Context c) {
        long ahora = System.currentTimeMillis();
        try {
            JSONObject avisados = leer(c, "avisados");
            if (enCurso(c, ahora, avisados).isEmpty()) { prefs(c).edit().remove("reintento").apply(); return; }
            aplicar(c, Vigia.bajar("alerts.pb"), ahora);
            prefs(c).edit().remove("reintento").apply();
        } catch (IOException e) { prefs(c).edit().putLong("reintento", ahora + 5 * 60000L).apply(); }
        catch (JSONException e) { prefs(c).edit().remove("reintento").apply(); }
    }

    static void aplicar(Context c, byte[] datos, long ahora) throws IOException, JSONException {
        Alertas a = Alertas.leer(datos);
        long s = ahora / 1000;
        // Vacío o viejo no quiere decir que todo esté bien ni que ya abrieron.
        if (a.avisos.isEmpty() || s - a.hora > VIEJO) throw new IOException("sin avisos de ahora");
        JSONObject avisados = leer(c, "avisados"), deVigia = Vigia.vistos(c);
        boolean vigia = Vigia.pedido(c).optBoolean("avisos");
        for (JSONObject v : enCurso(c, ahora, avisados)) {
            String id = v.getString("id");
            JSONArray planes = v.getJSONArray("planes");
            JSONObject siempre = planes.getJSONObject(0), antes = avisados.optJSONObject(id);
            if (antes != null && antes.optLong("sale") != v.getLong("sale")) antes = null;
            Set<String> vistas = new HashSet<String>();
            JSONArray w = antes == null ? new JSONArray() : antes.getJSONArray("claves");
            for (int i = 0; i < w.length(); i++) vistas.add(w.getString(i));
            Alertas.Aviso nuevo = null;
            boolean sigue = false;
            for (Alertas.Aviso x : a.avisos) {
                if (!importa(x, s) || !afecta(x, siempre)) continue;
                if (vistas.contains(x.clave())) { sigue = true; continue; }
                if (yaDicho(x, siempre, vigia, deVigia)) continue;
                vistas.add(x.clave());
                if (nuevo == null || x.efecto < nuevo.efecto) nuevo = x;
            }
            if (nuevo != null && ahora <= v.getLong("sale")) {
                avisar(c, v, nuevo, alterna(planes, a, s), s);
                antes = new JSONObject().put("sale", v.getLong("sale")).put("claves", new JSONArray(vistas)).put("nombre", v.optString("n"));
                avisados.put(id, antes);
            } else if (antes != null && !sigue && nuevo == null) {
                // Dos lecturas seguidas sin el aviso, por si TransMilenio lo quita un momento.
                if (antes.optInt("limpias") + 1 < 2) antes.put("limpias", 1);
                else {
                    avisados.remove(id);
                    Vigia.notificar(c, "salidas", "Antes de salir", "salida|" + id, "Tu ruta de siempre vuelve a servir", v.optString("n"), v.optString("n") + ". Reportado a las " + hora(a.hora) + " por TransMilenio.", "fav/" + id);
                }
            } else if (antes != null) antes.put("limpias", 0);
        }
        // Lo de días pasados ya no se sigue.
        JSONObject quedan = new JSONObject();
        for (java.util.Iterator<String> i = avisados.keys(); i.hasNext();) { String k = i.next(); if (avisados.getJSONObject(k).optLong("sale") + (SIGUE + 5) * 60000L > ahora) quedan.put(k, avisados.get(k)); }
        prefs(c).edit().putString("avisados", quedan.toString()).putLong("revisado", ahora).apply();
    }

    /** Solo cierres y desvíos que ya rigen y empezaron hace menos de un día: TransMilenio deja publicados desvíos por obras que llevan meses. */
    private static boolean importa(Alertas.Aviso x, long s) { return (x.efecto == 1 || x.efecto == 4) && x.vigente(s) && (x.empezo(s) == 0 || s - x.empezo(s) < NUEVO); }
    /** El aviso toca el plan si nombra una de sus rutas en una parada por la que pasa, o una parada donde se sube o se baja. */
    static boolean afecta(Alertas.Aviso x, JSONObject plan) {
        JSONObject cambia = plan.optJSONObject("e");
        if (comparten(plan.optJSONArray("r"), x.rutas)) return x.paradas.isEmpty() || comparten(plan.optJSONArray("p"), x.paradas);
        if (!x.rutas.isEmpty() || cambia == null) return false;
        for (String p : x.paradas) if (cambia.has(p)) return true;
        return false;
    }
    private static boolean comparten(JSONArray a, List<String> b) {
        for (int i = 0; a != null && i < a.length(); i++) if (b.contains(a.optString(i))) return true;
        return false;
    }
    /** Ya salió en una notificación de los buses favoritos. */
    private static boolean yaDicho(Alertas.Aviso x, JSONObject plan, boolean vigia, JSONObject vistos) {
        if (!vigia) return false;
        for (String l : plan.optString("l").split(" y |, ")) if (vistos.has(x.clave() + "|" + l)) return true;
        return false;
    }
    /** La primera de las otras formas de llegar que no toca nada de lo publicado. null si ninguna sirve. */
    private static JSONObject alterna(JSONArray planes, Alertas a, long s) {
        for (int i = 1; i < planes.length(); i++) {
            JSONObject p = planes.optJSONObject(i);
            boolean mala = p == null;
            for (Alertas.Aviso x : a.avisos) mala = mala || importa(x, s) && afecta(x, p);
            if (!mala) return p;
        }
        return null;
    }
    private static void avisar(Context c, JSONObject v, Alertas.Aviso x, JSONObject otra, long s) throws JSONException {
        JSONObject siempre = v.getJSONArray("planes").getJSONObject(0), e = siempre.optJSONObject("e");
        String donde = null, que = null;
        for (String p : x.paradas) if (donde == null && e != null && e.has(p)) donde = e.optString(p);
        JSONArray r = siempre.optJSONArray("r"), nombres = siempre.optJSONArray("rl");
        for (int i = 0; r != null && nombres != null && i < r.length(); i++) if (que == null && x.rutas.contains(r.optString(i))) que = nombres.optString(i);
        String mal = x.efecto == 1 ? donde != null && que == null ? donde + " está cerrada" : que != null && donde == null ? "la " + que + " no está pasando" : "la " + que + " no pasa por " + donde
                : que != null ? "la " + que + " tiene desvío" : "hay desvío en " + donde;
        StringBuilder t = new StringBuilder(x.titulo).append(x.titulo.endsWith(".") ? "" : ".");
        long desde = x.empezo(s);
        t.append(" Reportado ").append(desde > 0 ? "a las " + hora(desde) + " " : "").append("por TransMilenio.");
        if (otra != null) {
            int mas = otra.optInt("m") - siempre.optInt("m");
            t.append(" Puedes ir en ").append(otra.optString("l")).append(mas >= 5 ? ", unos " + mas + " min más" : "").append(mas > 30 ? ", o salir más tarde." : ".");
        }
        Vigia.notificar(c, "salidas", "Antes de salir", "salida|" + v.getString("id"), v.optString("n") + ": " + mal, t.toString(), t.toString(), "fav/" + v.getString("id"));
    }
    static String hora(long s) {
        java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("h:mm", Locale.US), m = new java.text.SimpleDateFormat("a", Locale.US);
        f.setTimeZone(BOGOTA); m.setTimeZone(BOGOTA);
        java.util.Date d = new java.util.Date(s * 1000);
        return f.format(d) + ("AM".equals(m.format(d)) ? "\u00a0a.\u00a0m." : "\u00a0p.\u00a0m.");
    }
}
