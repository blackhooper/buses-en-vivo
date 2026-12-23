package co.busesenvivo.prototipo;

import android.content.Context;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Las posiciones de un viaje, solo si la persona pidió su tiquete para ese viaje. Quedan en un archivo privado de la app,
 * no salen del celular y se borran cuando la interfaz ya sacó los tiempos. Los cálculos los hace la interfaz.
 */
class Recorrido {
    private static final int MAXIMO = 4000; // unas 11 horas
    private static File archivo(Context c) { return new File(c.getFilesDir(), "recorrido.txt"); }

    /** Empieza a guardar. Si es el mismo viaje que ya se estaba midiendo, sigue en el mismo archivo. */
    static synchronized boolean empezar(Context c, String clave, boolean sigue) {
        if (sigue) try { JSONObject o = leer(c); if (o != null && !o.getBoolean("fin") && o.getString("clave").equals(clave)) return true; } catch (JSONException e) { }
        archivo(c).delete();
        return poner(c, "clave " + clave.replace('\n', ' '));
    }
    static synchronized boolean anotar(Context c, long ms, double lat, double lon, float error) {
        return archivo(c).exists() && poner(c, ms + " " + Math.round(lat * 1e5) + " " + Math.round(lon * 1e5) + " " + Math.round(error));
    }
    /** Terminó el viaje. true si hay algo que medir. */
    static synchronized boolean terminar(Context c) {
        try {
            JSONObject o = leer(c);
            if (o == null || o.getBoolean("fin")) return false;
            if (o.getJSONArray("puntos").length() < 2) { borrar(c); return false; }
            return poner(c, "fin");
        } catch (JSONException e) { return false; }
    }
    static synchronized void borrar(Context c) { archivo(c).delete(); }

    private static boolean poner(Context c, String linea) {
        try { FileOutputStream o = new FileOutputStream(archivo(c), true); try { o.write((linea + "\n").getBytes("UTF-8")); } finally { o.close(); } return true; }
        catch (IOException e) { return false; }
    }
    /** {clave, fin, puntos: [[ms, lat, lon, error]]}, o null si no hay. */
    static synchronized JSONObject leer(Context c) throws JSONException {
        if (!archivo(c).exists()) return null;
        JSONObject r = new JSONObject().put("clave", "").put("fin", false);
        JSONArray v = new JSONArray();
        try {
            BufferedReader b = new BufferedReader(new InputStreamReader(new FileInputStream(archivo(c)), "UTF-8"));
            try {
                for (String l; (l = b.readLine()) != null; ) {
                    if (l.startsWith("clave ")) { r.put("clave", l.substring(6)); continue; }
                    if (l.equals("fin")) { r.put("fin", true); continue; }
                    String[] x = l.split(" ");
                    if (x.length != 4 || v.length() >= MAXIMO) continue;
                    try { v.put(new JSONArray().put(Long.parseLong(x[0])).put(Long.parseLong(x[1]) / 1e5).put(Long.parseLong(x[2]) / 1e5).put(Integer.parseInt(x[3]))); } catch (NumberFormatException cortada) { }
                }
            } finally { b.close(); }
        } catch (IOException e) { return null; }
        return r.put("puntos", v);
    }
    /** "midiendo", "listo" o "": lo que hay guardado. */
    static String estado(Context c) throws JSONException { JSONObject o = leer(c); return o == null ? "" : o.getBoolean("fin") ? "listo" : "midiendo"; }
}
